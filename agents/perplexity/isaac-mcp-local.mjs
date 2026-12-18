#!/usr/bin/env node
// isaac-claw MCP server for Perplexity Portable Computer (Local mode, stdio).
//
// Exposes the Isaac Control Server (isaac_sim/scripts/isaac_control_server.py) as a
// small set of named tools. Perplexity runs local stdio MCP servers on the host,
// outside its sandbox, so this talks straight to 127.0.0.1. Nothing leaves the machine.
//
// The task list is fetched LIVE from the control server and baked into the tool
// schemas as an enum, so the model can only ask for tasks that exist.
import http from "node:http";

const HOST = process.env.ISAAC_CONTROL_HOST || "127.0.0.1";
const PORT = parseInt(process.env.ISAAC_CONTROL_PORT || "5561", 10);

function cs(method, path, body, timeoutMs){
  const data = body ? JSON.stringify(body) : null;
  return new Promise((resolve)=>{
    const fail = (why)=> resolve({ error:"control server unreachable", detail:String(why),
      url:`http://${HOST}:${PORT}${path}`, fix:"start it with agents/perplexity/start.sh" });
    const req = http.request({ host: HOST, port: PORT, method, path, agent: new http.Agent({}),
      headers: { "Content-Type":"application/json", ...(data ? { "Content-Length": Buffer.byteLength(data) } : {}) } },
      (res)=>{ let b=""; res.on("data",d=>b+=d);
               res.on("end",()=>{ try{ resolve(JSON.parse(b)); }catch{ resolve({ raw:b.slice(0,2000) }); } }); });
    req.setTimeout(timeoutMs || 20000, ()=>req.destroy(new Error("timeout")));
    req.on("error", (e)=>fail(e.message||e));
    if (data) req.write(data);
    req.end();
  });
}

// With gui=true the control server answers as soon as the job is launched, but the web
// viewer only starts listening ~10 s later. Wait for it, so the link we hand back works.
function viewerUp(url){
  return new Promise((resolve)=>{
    const req = http.get(url.replace("localhost","127.0.0.1"), (res)=>{ res.resume(); resolve(res.statusCode === 200); });
    req.setTimeout(1500, ()=>req.destroy(new Error("timeout")));
    req.on("error", ()=>resolve(false));
  });
}
async function withViewer(r){
  if (!r || !r.viewer_url) return r;
  const until = Date.now() + 60000;
  while (Date.now() < until){
    if (await viewerUp(r.viewer_url)){ r.viewer_ready = true; return r; }
    await new Promise(s=>setTimeout(s, 1500));
  }
  r.viewer_ready = false;
  r.viewer_note = "the viewer did not answer within 60 s; the job may still be starting or may have failed, check job_status";
  return r;
}

// Always live: a robot imported a moment ago must show up as a task straight away.
async function tasks(){
  const o = await cs("GET","/envs");
  return Array.isArray(o.environments) ? o.environments.filter(e=>e.available !== false) : null;
}
const taskField = (list)=> (list && list.length)
  ? { type:"string", description:"task id (from list_tasks)", enum:list.map(e=>e.id) }
  : { type:"string", description:"task id (from list_tasks)" };

async function buildTools(){
  const t = await tasks();
  const task = taskField(t);
  const none = { type:"object", properties:{} };
  return [
    { name:"list_tasks", description:"List the robot training tasks this machine can run (id, robot, terrain).", inputSchema:none },
    { name:"job_status", description:"Is a training / play / recording job running right now? Coarse: kind, task, elapsed time.", inputSchema:none },
    { name:"train_task", description:"Start reinforcement-learning training for a task. ONE GPU job at a time. Headless by default; gui=true adds a web viewer.",
      inputSchema:{ type:"object", properties:{
        task,
        num_envs:{ type:"integer", description:"parallel simulated robots. More learns faster and better; 4096 is the usual value, below ~1024 a walking policy rarely learns." },
        max_iterations:{ type:"integer", description:"PPO iterations to run. Always set it." },
        seed:{ type:"integer" },
        gui:{ type:"boolean", description:"true = also serve a 3D web viewer. The reply has viewer_url and viewer_ready; the call waits until the viewer answers." },
        checkpoint:{ type:"string", description:"resume from a checkpoint: 'best' or a path" },
        params:{ type:"object", description:"hyperparameters by friendly name, e.g. {learning_rate:1e-3, entropy_coef:0.01, gamma:0.99, num_steps_per_env:24, reward_track_lin_vel:2.0}. Valid names and safe ranges come from tuning_guide." } },
        required:["task","max_iterations"] } },
    { name:"training_status", description:"Progress of the running (or last) training run: iteration, mean reward, episode length, fall rate, iteration time, ETA.", inputSchema:none },
    { name:"evaluate_run", description:"Evaluate a finished or running training run from its metrics: final reward, reward trend, episode length, share of episodes that fell over vs. survived, per-term rewards. Use for 'is the policy good?', 'did it learn?', 'compare with the last run'.",
      inputSchema:{ type:"object", properties:{ log:{ type:"string", description:"log name from list_runs; omit for the latest run" } } } },
    { name:"list_runs", description:"Past runs (newest first) and, for a task, its trained checkpoints (most-trained first).",
      inputSchema:{ type:"object", properties:{ task } } },
    { name:"tuning_guide", description:"The tuning guide for the RL backend: valid knob names, safe ranges and a symptom -> fix table. Read it BEFORE choosing params for train_task.",
      inputSchema:{ type:"object", properties:{ backend:{ type:"string", description:"rsl_rl (default)" } } } },
    { name:"play_policy", description:"Run a trained policy in simulation to test it. Exports policy.onnx next to the checkpoint. Runs until stop_job. gui=true adds the web viewer.",
      inputSchema:{ type:"object", properties:{ task,
        checkpoint:{ type:"string", description:"'best' (default: the most-trained run) or a path" },
        num_envs:{ type:"integer" }, gui:{ type:"boolean" } }, required:["task"] } },
    { name:"record_video", description:"Run a trained policy headless for a fixed number of steps and save an mp4 of it. Ends by itself.",
      inputSchema:{ type:"object", properties:{ task,
        checkpoint:{ type:"string" }, steps:{ type:"integer", description:"simulation steps to record (default 300)" } }, required:["task"] } },
    { name:"search_assets", description:"Search NVIDIA SimReady Central for simulation-ready robots and objects (name, maker, type, licence, mass, size). ONLINE: this sends the search words to the public catalog. Use for 'find a robot', 'what robots can I import', 'search SimReady'.",
      inputSchema:{ type:"object", properties:{ query:{ type:"string", description:"what to look for, e.g. 'quadruped robot', 'humanoid', 'robot gripper'" }, limit:{ type:"integer", description:"how many results (default 5, max 10)" } }, required:["query"] } },
    { name:"import_asset", description:"Download a SimReady Central asset package (ONLINE download, pinned to its revision) and, if it is a legged robot, read its joints, feet, mass and limits from the USD and create a training task for it. Returns the new task id to pass to train_task, the licence, and notes on what was assumed. Takes up to a few minutes.",
      inputSchema:{ type:"object", properties:{ url:{ type:"string", description:"the asset's url exactly as returned by search_assets" }, max_mb:{ type:"integer", description:"refuse packages larger than this many MB (default 600)" } }, required:["url"] } },
    { name:"list_assets", description:"Robots already imported from SimReady Central on this machine, with licence and whether each is trainable.", inputSchema:none },
    { name:"watch_policy", description:"LOOK at a trained policy. Records it for a few seconds and returns a motion-trail PICTURE (six moments overlaid: a robot that walked appears as a row of copies along its path, one that stood still appears once) plus motion numbers and the run's metrics. Use for 'watch it', 'look at the robot', 'what is wrong with the gait', and before proposing a fix. Takes about a minute; needs a free GPU.",
      inputSchema:{ type:"object", properties:{ task,
        checkpoint:{ type:"string", description:"'best' (default: the most-trained run) or a path from list_runs" },
        steps:{ type:"integer", description:"simulation steps to record (default 300)" } }, required:["task"] } },
    { name:"compare_runs", description:"Two training runs side by side with the change in reward, episode length and fall rate, and which is better. Defaults to the two most recent runs. Use for 'did it help?', 'was that better?'.",
      inputSchema:{ type:"object", properties:{ a:{ type:"string", description:"older run's log name (from list_runs); omit for the previous run" }, b:{ type:"string", description:"newer run's log name; omit for the latest run" } } } },
    { name:"stop_job", description:"Stop the running training / play / recording job and free the GPU.", inputSchema:none },
  ];
}

const pickDefined = (o)=> Object.fromEntries(Object.entries(o).filter(([,v])=> v !== undefined && v !== null && v !== ""));
function sample(arr, n){ if (!Array.isArray(arr) || arr.length <= n) return arr || []; const out=[]; for(let i=0;i<n;i++) out.push(arr[Math.round(i*(arr.length-1)/(n-1))]); return out; }

function summarise(tr){
  const m = tr && tr.metrics;
  if (!m) return { error:"no training run found yet" };
  const h = m.reward_history || [];
  const t = m.terminations || {};
  return pickDefined({
    running: tr.running, task: m.task, log: m.log_file, finished: m.finished,
    iteration: m.iteration, max_iterations: m.max_iterations,
    mean_reward: m.mean_reward, mean_episode_length: m.mean_episode_length,
    fell_over: m.fell_over, survived_to_time_out: t.time_out,
    action_std: m.action_std, iteration_time_s: m.iteration_time_s, eta: m.eta,
    elapsed_seconds: tr.elapsed_seconds,
    reward_curve: sample(h, 12),
    reward_change: h.length > 1 ? +(h[h.length-1] - h[0]).toFixed(3) : undefined,
    reward_terms: m.reward_terms, error: m.error });
}

async function call(name, a){
  a = a || {};
  if (name==="list_tasks"){
    const o = await cs("GET","/envs");
    if (!Array.isArray(o.environments)) return o;
    const ok = o.environments.filter(e=>e.available !== false);
    const out = { tasks: ok.map(e=>pickDefined({ id:e.id, robot:e.robot, category:e.category, terrain:e.terrain })) };
    const missing = o.environments.filter(e=>e.available === false);
    if (missing.length){
      out.not_runnable_here = missing.length;
      out.reason = missing[0].unavailable_reason || "Isaac Lab 3 was not found";
      out.fix = "install Isaac Lab 3, or set ISAAC_LAB3_DIR / ISAAC_LAB3_PYTHON, then restart agents/perplexity/start.sh";
    }
    return out;
  }
  if (name==="job_status") return cs("GET","/status");
  if (name==="train_task") return withViewer(await cs("POST","/train", pickDefined({ task:a.task, num_envs:a.num_envs, max_iterations:a.max_iterations,
      seed:a.seed, gui:a.gui||undefined, checkpoint:a.checkpoint, params:(a.params && typeof a.params==="object") ? a.params : undefined })));
  if (name==="training_status"){ const s = summarise(await cs("GET","/training")); delete s.reward_terms; return s; }
  if (name==="evaluate_run") return summarise(await cs("GET","/training"+(a.log ? "?log="+encodeURIComponent(a.log) : "")));
  if (name==="list_runs"){
    const r = await cs("GET","/runs");
    const out = { runs: (r.runs||[]).slice(0,15).map(x=>x.log) };
    if (a.task){ const c = await cs("GET","/checkpoints?task="+encodeURIComponent(a.task)); out.checkpoints = (c.runs||[]).slice(0,8).map(x=>({ run:x.run, iteration:x.iteration, checkpoint:x.checkpoint })); }
    return out;
  }
  if (name==="tuning_guide") return cs("GET","/tuning?backend="+encodeURIComponent(a.backend||"rsl_rl"));
  if (name==="play_policy") return withViewer(await cs("POST","/play", pickDefined({ task:a.task, checkpoint:a.checkpoint, num_envs:a.num_envs, gui:a.gui||undefined })));
  if (name==="record_video") return cs("POST","/record", pickDefined({ task:a.task, checkpoint:a.checkpoint, steps:a.steps }));
  if (name==="search_assets") return cs("GET","/assets/search?q="+encodeURIComponent(a.query||"")+"&limit="+encodeURIComponent(a.limit||5), null, 70000);
  if (name==="import_asset") return cs("POST","/assets/import", pickDefined({ url:a.url, max_mb:a.max_mb }), 1500000);
  if (name==="list_assets") return cs("GET","/assets");
  if (name==="compare_runs") return cs("GET","/compare?"+[a.a && "a="+encodeURIComponent(a.a), a.b && "b="+encodeURIComponent(a.b)].filter(Boolean).join("&"));
  if (name==="watch_policy") return watchPolicy(a);
  if (name==="stop_job") return cs("POST","/stop",{});
  return { error:"unknown tool "+name };
}

// Record the policy, wait for the recording to finish, then fetch the motion-trail
// picture. Returns MCP content with BOTH text (numbers) and the image.
async function watchPolicy(a){
  const rec = await cs("POST","/record", pickDefined({ task:a.task, checkpoint:a.checkpoint, steps:a.steps }));
  if (rec.error) return rec;
  const until = Date.now() + 150000;
  let st;
  do { await new Promise(s=>setTimeout(s, 2500)); st = await cs("GET","/status"); }
  while (st.running && Date.now() < until);
  if (st.running) return { error:"the recording did not finish within 150 s", job: st };
  const t = await cs("GET","/trail?frames=6");
  if (t.error) return { error:t.error, hint:"the recording may have failed; check job_status" };
  const img = t.image_jpeg_base64; delete t.image_jpeg_base64;
  // The comparison is done here, not by the model: tested, the local model reads the
  // picture well but misjudges ratios of the numbers.
  const first = t.moving_percent[0] || 0, late = t.moving_percent_late;
  const ratio = first > 0 ? +(late / first).toFixed(2) : 0;
  const verdict = ratio >= 0.6 ? "KEPT MOVING" : ratio < 0.4 ? "STOPPED" : "SLOWED DOWN";   // cut-offs set on five recordings
  const facts = {
    watched: { run:t.run, checkpoint_iteration:t.checkpoint_iteration, video:t.video },
    measured_motion: { verdict, kept_moving_ratio: ratio,
      meaning: "how much of the picture was still changing in the second half of the clip, compared with the start. KEPT MOVING = 0.6 or more, STOPPED = under 0.4." },
    how_to_read_the_picture: "Six moments are overlaid. A ROW OF COPIES of a robot spread along the floor = it walked. ONE sharp copy = it stood in place. A robot lying on the floor = it fell.",
  };
  return { __content: [ { type:"text", text: JSON.stringify(facts, null, 1) }, { type:"image", data: img, mimeType:"image/jpeg" } ] };
}

const send = o => process.stdout.write(JSON.stringify(o)+"\n");
let buf="";
process.stdin.on("data", async d => {
  buf += d.toString(); let i;
  while((i = buf.indexOf("\n")) >= 0){
    const line = buf.slice(0,i).trim(); buf = buf.slice(i+1);
    if(!line) continue;
    let m; try{ m = JSON.parse(line); }catch{ continue; }
    const { id, method, params } = m;
    if(method==="initialize") send({jsonrpc:"2.0",id,result:{protocolVersion:"2024-11-05",capabilities:{tools:{}},serverInfo:{name:"isaac",version:"2.2.0"}}});
    else if(method==="tools/list") send({jsonrpc:"2.0",id,result:{tools: await buildTools()}});
    else if(method==="tools/call"){ const r = await call(params&&params.name, params&&params.arguments);
      if (r && r.__content) send({jsonrpc:"2.0",id,result:{content:r.__content}});
      else send({jsonrpc:"2.0",id,result:{content:[{type:"text",text: typeof r==="string" ? r : JSON.stringify(r, null, 1)}], isError: !!(r && r.error && !r.metrics)}}); }
    else if(method==="ping") send({jsonrpc:"2.0",id,result:{}});
    else if(method && method.startsWith("notifications/")){ /* no response */ }
    else if(id!==undefined) send({jsonrpc:"2.0",id,error:{code:-32601,message:"method not found: "+method}});
  }
});
process.stdin.on("end", ()=>process.exit(0));
process.stdin.resume();
