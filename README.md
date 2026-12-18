# Sim2Real Perplexity Agent

**Train, tune, test and evaluate robot policies in NVIDIA Isaac Lab by talking to Perplexity Portable Computer.** The PPLX 27B model, the simulator and the training all run on one Dell laptop GPU. No cloud model is used.

[![Self-test](https://github.com/kabilankb/isaac-claw-perplexity/actions/workflows/selftest.yml/badge.svg)](https://github.com/kabilankb/isaac-claw-perplexity/actions/workflows/selftest.yml)

**[Project page](https://kabilankb.github.io/isaac-claw-perplexity/)** · [One-page brief (PDF)](docs/Sim2Real_Perplexity_Agent_brief.pdf) · [Setup](#setup) · [Results](#results-on-the-laptop) · [How it works](#how-it-works)

[![The trained MicroDuck policy walking](docs/media/microduck-poster.jpg)](https://kabilankb.github.io/isaac-claw-perplexity/#results)

**Screen recording of the chat:** [watch on the project page](https://kabilankb.github.io/isaac-claw-perplexity/#chat) or open [`docs/media/perplexity-chat.mp4`](docs/media/perplexity-chat.mp4). In one session PPLX 27B lists the trainable tasks, starts a 4,096-robot MicroDuck training run, reports its progress, and declines to start a second GPU job without asking. 0.00 credits used.

[![Perplexity Portable Computer starting a training run through the isaac tools](docs/media/perplexity-chat-poster.jpg)](https://kabilankb.github.io/isaac-claw-perplexity/#chat)

*Build with Perplexity.*

## The problem

Teaching a robot to walk in simulation is a solved recipe. Running the recipe is still a job for a specialist:

- **Setup is a wall of flags.** A training run is a long command with a task id, an environment count, iterations and a dozen Hydra overrides. One wrong name aborts it after a minute of start-up.
- **Tuning is guesswork.** Which of forty knobs fixes "it shuffles instead of stepping"? The answer is in papers and forum threads, not in the tool.
- **Evaluation is log reading.** Whether a policy is any good is buried in thousands of lines of console output.

Sim2Real Perplexity Agent is for students, hobbyists and small robotics labs who own a capable workstation and an open robot, and do not have a reinforcement-learning engineer. Robot designs and training data stay on the machine that owns them.

## Why a Dell workstation and Perplexity

**Dell Pro Max 16 Plus: a robot-learning lab that fits in a bag**

- **24 GB RTX PRO 5000 Blackwell.** It holds the 16.8 GB model and 4,096 training robots together, peaking at 23.98 GB. That is the whole demo on one GPU.
- **Workstation speed on a laptop.** 58,500 to 74,700 simulation steps per second while the model stays loaded, and a walking policy in 17 minutes.
- **128 GB of memory and a Core Ultra 9 285HX.** The simulator, the trainer, the model server and the desktop run side by side without swapping.
- **No cloud GPU to rent.** Robot designs, training data and checkpoints stay on a machine you own.

**Perplexity Portable Computer: the agent stack, already built**

- **Everything but the robotics is included.** Chat, local model serving, skills, the MCP client and approvals come with the app. This project adds a 212-line MCP server and a 116-line skill.
- **PPLX 27B is the right size.** It fits a 24 GB GPU with room to train, keeps a 64K context, and picked the right tool and started a training run in about 10 seconds.
- **Local mode you can verify.** The chat shows "You're working locally", the usage panel shows 0.00 credits, and cloud models can be blocked in settings.
- **Approval before action.** Perplexity asks before each `isaac` tool runs, which matters when a tool call starts a GPU job.
- **Local tools reach the hardware.** Local MCP servers run outside the sandbox, so the agent can drive the simulator directly.

## What it does

You talk to Perplexity. The local model picks one tool. Ordinary code does the work.

| You say | Tool the model calls | What happens |
|---|---|---|
| *What can I train?* | `list_tasks` | Lists the tasks this machine can run |
| *Train the microduck to walk on flat ground* | `train_task` | Starts 4,096 simulated robots and reports every setting applied |
| *Use a lower learning rate and reward forward speed more* | `tuning_guide`, then `train_task` with `params` | Takes values from the guide's safe ranges; unknown knobs are refused and reported |
| *How is the training going?* | `training_status` | Iteration, mean reward, iteration time, ETA |
| *Is the policy any good?* | `evaluate_run` | Reward trend, share of episodes that fell or survived, a verdict |
| *Show past runs* | `list_runs` | Logs and trained checkpoints |
| *Show me the robot walking* | `play_policy` / `record_video` | Live web viewer, or an mp4 |
| *Find me a quadruped robot* | `search_assets` | Searches NVIDIA SimReady Central: name, maker, type, licence, mass |
| *Import the Lite3 and train it* | `import_asset`, then `train_task` | Downloads the package, reads the robot from its USD, creates a task for it |
| *Watch it and tell me what is wrong* | `watch_policy` | Records the policy and returns a motion-trail picture plus measured motion; the model names one symptom and one change |
| *Did it help?* | `compare_runs` | Two runs side by side, with the change in fall rate and which is better |
| *Stop it* | `stop_job` | Stops the job and frees the GPU |

## Import a robot from SimReady Central and train it

[SimReady Central](https://huggingface.co/spaces/nvidia/simready-central) is NVIDIA's public catalog of simulation-ready robots and objects from their makers. The agent can search it, import a robot, work out how to stand it up, and train it, without a hand-written config.

![DEEP Robotics Lite3 walking, as a motion trail](docs/media/watch-lite3.jpg)

*DEEP Robotics Lite3, imported from SimReady Central and trained on this laptop. Asset by DEEP Robotics, CC-BY-4.0. Recording: [`docs/media/lite3-walk.mp4`](docs/media/lite3-walk.mp4).*

| Step | What happened with the Lite3 |
|---|---|
| Search | `search_assets` returned Lite3, X30, M20 and others with maker, type, licence and mass |
| Import | `import_asset` downloaded the 37 MB package at its pinned revision and checked every file size |
| Read from the USD | 17 bodies, 12 revolute joints with limits and torque limits, four feet, root body, 11.9 kg |
| Derived | A standing pose from the joint limits (knee 1.55 rad, thigh −0.77 rad), a standing height of 0.31 m, starting gains from the mass |
| Trained | 600 iterations with 4,096 robots in 4 min 28 s next to PPLX 27B, peaking at 23.5 GB |
| Result | Mean reward 36.3; 98.6% of episodes ran to the end, 1.4% ended in a fall. The model read its picture as walking |

Limits of the import:

- Automatic tasks cover four-legged robots. A humanoid (DEEP Robotics DR02) and a gripper (Robotiq Hand-E) imported correctly, and the tool said plainly that no training task was made for them.
- One quadruped has been trained end to end. The others in the catalog should work the same way but are untested.
- The gains are a starting point worked out from the robot's mass, not the maker's controller gains. The tool says so in its notes.
- Imported files go to `assets/`, which is not committed. Each asset keeps its maker's licence.

## The agent watches the robot and fixes it

PPLX 27B can read images, so the agent does not stop at numbers. It looks at the robot, names what is wrong, proposes one change, retrains from that policy and looks again.

| Before | After 300 more iterations |
|---|---|
| ![Each robot appears once, standing in place](docs/media/watch-before.jpg) | ![Robots appear as rows of copies along their paths](docs/media/watch-after.jpg) |
| Measured motion: STOPPED (0.12). Model: "one sharp copy, standing in place". Symptom: **standing still**. Proposed change: forward-speed reward 2.0 → 3.0 | Measured motion: KEPT MOVING (0.65). Model: "a clear row of copies spread along the floor". Symptom: **walking**, no fix. Reward 1.2 → 109.1, falls 100% → 23% |

- **A picture the model can read.** `watch_policy` records the policy and overlays six moments into one motion trail: a robot that walked becomes a row of copies, one that stood still appears once. It takes 38 seconds.
- **Measured, then described.** The tool measures how much of the scene kept moving and returns a verdict with the picture. The model describes what it sees, checks for fallen robots and names one symptom in about 9 seconds.
- **One change per round.** The skill maps each symptom to a single change and retrains from the watched checkpoint for 300 iterations (7 min 43 s here). `compare_runs` answers "did it help?".

**A second robot.** The Unitree G1 humanoid was trained and watched through the same tools: 600 iterations with 4,096 robots in 14 min 51 s next to PPLX 27B (peak 23.8 GB), mean reward 24.7, 99.6% of episodes without a fall. The model read its picture as "rows of copies spread out, some with legs mid-stride" and named it walking. The crop adapts to the robot and camera, and Isaac Lab's velocity arrows are removed.

![Unitree G1 humanoids walking, as a motion trail](docs/media/watch-g1.jpg)

The recording behind that picture is [`docs/media/g1-walk.mp4`](docs/media/g1-walk.mp4). Asked "what is going on" in the Perplexity chat mid-run, the agent reported iteration 258 of 600, reward 8.43 and 99% of episodes surviving.

What testing showed:

- Stacked frames did not work: the model called the walking policy "standing" and the standing one "walking". The motion trail fixed that.
- Left to compare the motion numbers itself, the model got one of four cases wrong. With the comparison done in the tool, it named the right symptom in 10 of 10 repeat runs across five recordings of two robots. The cut-offs were set on those same five recordings.
- The retrain used 4,096 robots where the original run used 64, so the improvement cannot be credited to the reward change alone.
- This round was run through the same tools with the skill as the model's instructions, calling the local model directly. It has not yet been recorded inside the Perplexity chat.

## Results on the laptop

Measured on 18 December 2026 on the laptop below, with PPLX 27B loaded in Perplexity the whole time. Task: MicroDuck, flat terrain.

| Run | Robots | Iterations | Wall time | Mean reward | Fell over | Verdict |
|---|---:|---:|---:|---:|---:|---|
| Started from the Perplexity chat | 64 | 769 | 12 min 22 s | 0.05 | 100% | Not learned |
| Started from the Perplexity chat | 4,096 | 143 | 2 min 49 s | 86.15 | 35% | Learning |
| Started through the same MCP tools | 4,096 | 600 | 17 min 28 s | 109.10 | 15% | Learned |
| Started from the Perplexity chat | 4,096 | 1,500 | 41 min 21 s | 122.33 | 7% | Learned |

The first run used 64 robots, a sensible guess for a laptop. It ran for 12 minutes and learned nothing. The evaluation numbers said so plainly, and the fix was more robots, not different hyperparameters. The skill now defaults to 4,096.

| Measurement | Value |
|---|---:|
| GPU memory in use with PPLX 27B loaded and the desktop running | 22.9 GB of 24.5 GB |
| Peak GPU memory while 4,096 robots trained next to the model | 23.98 GB of 24.5 GB |
| Simulation speed during training | 58,500 to 74,700 steps per second |
| Time per training iteration (4,096 robots) | 1.3 to 1.7 s |
| Cloud models in Local mode | Blocked in Perplexity settings |

Training fits next to the model because Isaac Lab 3's Newton physics runs the whole batch in about 1 GB of GPU memory.

## The machine

| Component | Specification |
|---|---|
| System | Dell Pro Max 16 Plus (MB16250) |
| GPU | NVIDIA RTX PRO 5000 Blackwell Generation Laptop GPU, 24 GB |
| CPU | Intel Core Ultra 9 285HX |
| Memory | 128 GB |
| Storage | 2 TB NVMe SSD |
| Operating system | Ubuntu 24.04.4 LTS, NVIDIA driver 595.99, CUDA 13.2 |
| Harness | Perplexity Portable Computer 26.12.1, Local mode |
| Local model | PPLX 27B, 16.8 GB (4-bit GGUF), served by llama.cpp on 127.0.0.1, 64K context |
| Simulation and training | Isaac Lab 3.0, Newton physics, Warp 1.17, PyTorch 2.11, RSL-RL 5.5 |

## How it works

```
You ──► Perplexity Portable Computer ──► isaac MCP server ──► Isaac Control Server ──► Isaac Lab 3
        (harness, Local mode)            (15 tools, stdio)    (127.0.0.1:5561)         Newton + RSL-RL
              ▲                          + isaac-claw skill   one GPU job at a time    4,096 robots
              ▼
          PPLX 27B (llama.cpp, same GPU)
```

Perplexity Portable Computer is the harness: the chat, the local model, the skill loader and the MCP client. This repository adds three small pieces.

- **`agents/perplexity/isaac-mcp-local.mjs`** is a local (stdio) MCP server with 15 tools. Task ids are fetched live from the control server and offered to the model as a fixed list, so it cannot ask for a task that does not exist.
- **`agents/perplexity/plugin/`** holds the `isaac-claw` skill: which tool fits which request, which defaults to use, and how to turn metrics into a verdict.
- **`isaac_sim/scripts/isaac_control_server.py`** is a standard-library Python server. It launches and stops jobs, allows one GPU job at a time, maps friendly knob names to Hydra overrides, refuses unknown ones, parses training logs into metrics and picks checkpoints.

The model plans and explains. It never writes the training command.

**What leaves the device:** no model call, ever. Two tools go online when you ask for them: `search_assets` sends your search words to NVIDIA's public SimReady Central catalog, and `import_asset` downloads the chosen package from Hugging Face. Perplexity asks before each one, and everything else works without a network. Installing downloads Perplexity, the model, Isaac Lab and Python packages. The control server and the MCP server listen on `127.0.0.1` only.

## Setup

You need an NVIDIA RTX GPU with 24 GB or more (or a Dell Pro Precision with GB10), Ubuntu, Node.js 18+ and Python 3.

**1. Install Perplexity Portable Computer** and download PPLX 27B under Settings → Local Inference.

```bash
sudo curl -fsSL https://packages.perplexity.ai/perplexity.gpg -o /usr/share/keyrings/perplexity.gpg
echo "deb [signed-by=/usr/share/keyrings/perplexity.gpg] https://packages.perplexity.ai/deb stable main" | sudo tee /etc/apt/sources.list.d/perplexity.list
sudo apt-get update && sudo apt-get install perplexity
```

**2. Install Isaac Lab 3** with [uv](https://docs.astral.sh/uv/).

```bash
git clone https://github.com/isaac-sim/IsaacLab ~/IsaacLab
cd ~/IsaacLab && UV_HTTP_TIMEOUT=600 uv sync
uv pip install viser moviepy    # web viewer and video recording
```

**3. Get this project and check it.** The self-test needs no GPU and no Isaac Lab.

```bash
git clone https://github.com/kabilankb/isaac-claw-perplexity ~/isaac-claw-perplexity
cd ~/isaac-claw-perplexity
agents/perplexity/selftest.sh
```

**4. Start the control server** in a terminal and leave it running.

```bash
agents/perplexity/start.sh
```

It finds Isaac Lab in `~/IsaacLab` (a uv `.venv`, or a conda env that has it installed). Override with `ISAAC_LAB3_DIR` and `ISAAC_LAB3_PYTHON`.

**5. Add the MCP server in Perplexity:** Settings → MCP servers → Add MCP server → Local (stdio).

| Field | Value |
|---|---|
| Name | `isaac` |
| Command | the absolute path from `which node`, for example `/usr/bin/node` |
| Arguments | `/home/YOU/isaac-claw-perplexity/agents/perplexity/isaac-mcp-local.mjs` |

**6. Import the skill:** Plugins → upload `dist/isaac-claw-plugin.zip`. The upload dialog takes a zip with `plugin.json` at its root, not a folder. Uploading only `agents/perplexity/plugin/skills/isaac-claw/SKILL.md` also works.

**7. Ask.** Start a new session, pick PPLX 27B under Local, and try:

```
what can I train?
train the microduck to walk on flat ground
how is the training going?
is the policy any good?
record a video of it
```

To keep every step on the device, set cloud models, web search and web connectors to "Never allow" under Settings → Local Inference.

## Adding a task

Add an entry to `isaac_lab/envs_registry.json` with an `id` that your Isaac Lab checkout registers, then restart the control server. Task ids differ between Isaac Lab versions; `start.sh` prints the checkout it uses.

## Limits

- Tested end to end on three robots on flat terrain: MicroDuck, Unitree G1 and an imported DEEP Robotics Lite3. The other listed tasks (H1, Cassie, Go2, ANYmal-D) depend on the ids in your Isaac Lab version.
- Evaluation reads training metrics. It does not run a separate held-out test suite.
- `play_policy` and `record_video` default to the most-trained run, which is not always the best one. Pass a checkpoint from `list_runs` to choose.
- The laptop serves one model request at a time with a 64K context, so this is a single agent.
- The web viewer (`gui`) takes about 10 seconds to come up; the tools wait for it before replying.
- The full Isaac Sim renderer does not fit next to the model in 24 GB; the viewer is the lightweight web one.
- The control server also contains a sim-to-real pipeline from an earlier project. It is not exposed to Perplexity and is not part of this entry.

## Repository layout

```
agents/perplexity/
  start.sh                 start the control server
  selftest.sh              no-GPU check of the server and the MCP tools
  isaac-mcp-local.mjs      MCP server (stdio) for Perplexity
  plugin/                  plugin.json + skills/isaac-claw/SKILL.md
isaac_sim/scripts/isaac_control_server.py
isaac_lab/envs_registry.json            the tasks offered to the model
isaac_lab/scripts/isaaclab3_launch.py   wrapper around the isaaclab CLI
isaac_lab/scripts/motion_trail.py       recording → one motion-trail picture
isaac_lab/scripts/simready_import.py    SimReady package → local files + robot description
isaac_lab/scripts/simready_tasks.py     imported robot → trainable task
policies/                               tuning guides served by tuning_guide
docs/                                   the project page
```

## Credits

[Isaac Lab](https://github.com/isaac-sim/IsaacLab) and [Newton](https://github.com/newton-physics/newton) for simulation, [RSL-RL](https://github.com/leggedrobotics/rsl_rl) for training, the MicroDuck open robot and its Isaac Lab task, and [NVIDIA SimReady Central](https://huggingface.co/spaces/nvidia/simready-central). The Lite3 asset is by DEEP Robotics (CC-BY-4.0).

This is an independent community project by Kabilan KB. It is not an official product of Dell Technologies, NVIDIA or Perplexity, and none of them endorse it.

## License

Apache 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
