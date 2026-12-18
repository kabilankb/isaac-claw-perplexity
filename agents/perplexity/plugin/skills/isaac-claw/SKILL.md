---
name: isaac-claw
description: 'Train, tune, test and evaluate robot policies in NVIDIA Isaac Lab on this machine. Use when the user asks what robots or tasks can be trained, to train a robot, to change training settings or reward weights, how training is going, whether a policy is good, to play or test a policy, to record a video of it, or to stop a job.'
---

# Isaac Claw

You control Isaac Lab ONLY through the `isaac` MCP tools. One tool call per step.

## Which tool

| User says | Tool |
|---|---|
| what can I train / list tasks / list robots | `list_tasks` |
| train <robot> ... | `train_task` |
| train with <setting> / tune / fix <symptom> | `tuning_guide`, then `train_task` with `params` |
| how is the training going | `training_status` |
| is it good / did it learn / evaluate / compare | `evaluate_run` |
| show past runs / checkpoints | `list_runs` |
| play / test / show the policy | `play_policy` |
| record / make a video | `record_video` |
| stop | `stop_job` |
| is anything running | `job_status` |

## Rules

- The task id must come from `list_tasks`. If the user's words do not match an id,
  call `list_tasks` and pick the closest one. Say which id you picked.
- Always pass `max_iterations`. If the user gives none, use 600.
- If the user gives no `num_envs`, use 4096. Fewer than about 1024 rarely learns to walk.
- Hyperparameters and reward weights go in `params`, by the names in `tuning_guide`.
  Call `tuning_guide` first and take values inside its safe ranges. Do not guess.
- Only ONE GPU job runs at a time. If a tool answers "a GPU job is already running",
  tell the user what is running and ask before calling `stop_job`.
- `play_policy` and `record_video` use the MOST-TRAINED run by default. To test one
  particular run, call `list_runs` with the task and pass that run's `checkpoint`.
- With `gui`, give the user `viewer_url` only when `viewer_ready` is true. If it is
  false, say the viewer did not start and call `job_status`.
- `play_policy` runs until stopped. After the user has seen it, offer `stop_job`.
- Do not run shell commands, write scripts or edit files to control the simulator.
- If a tool returns `error`, STOP and show the error text word for word.

## Reporting

Say only what the tool returned.

- After `train_task`: the task, `num_envs`, `max_iterations`, every item in
  `applied_overrides`, and every item in `skipped_params` (these were NOT applied).
- For `training_status`: iteration out of max, mean reward, iteration time, ETA.
- For `evaluate_run`, give a verdict from these numbers and quote them:
  - `fell_over` is the share of episodes that ended in a fall (1 = all, 0 = none).
  - `survived_to_time_out` is the share that lasted the whole episode.
  - `reward_curve` first to last shows whether it was still improving.
  - Good: `fell_over` under 0.25 and reward still rising or flat at a high value.
  - Not learned: `fell_over` near 1 or reward near 0. Suggest more `num_envs` or
    more iterations before suggesting any hyperparameter change.
