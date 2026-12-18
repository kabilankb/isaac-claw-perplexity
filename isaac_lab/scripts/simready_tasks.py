"""Trainable tasks for robots imported from SimReady Central.

Every robot in assets/registry.json gets a velocity-tracking task on flat terrain,
registered as  SimReady-Velocity-Flat-<Name>.  The task reuses Isaac Lab's stock
locomotion task and swaps in the imported USD plus a robot description that
simready_import.py derived from the asset itself (joints, standing pose, feet, mass).

Imported by isaaclab3_launch.py before the isaaclab CLI starts. Only gymnasium is
imported here; the Isaac Lab config classes are built lazily, when the CLI asks for them.
"""
import json
import os
from pathlib import Path

import gymnasium as gym

ASSETS_DIR = Path(os.environ.get("ISAAC_CLAW_ASSETS", Path(__file__).resolve().parents[2] / "assets"))
REGISTRY = ASSETS_DIR / "registry.json"


def robots():
    try:
        return [r for r in json.loads(REGISTRY.read_text()).get("robots", []) if r.get("trainable")]
    except (OSError, json.JSONDecodeError):
        return []


def task_id(robot):
    return f"SimReady-Velocity-Flat-{robot['name']}"


def _env_cfg(robot):
    from isaaclab_newton.sim.schemas import NewtonArticulationCfg
    from isaaclab_physx.sim.schemas import PhysxArticulationCfg, PhysxRigidBodyCfg

    import isaaclab.sim as sim_utils
    from isaaclab.actuators import ImplicitActuatorCfg
    from isaaclab.assets.articulation import ArticulationCfg
    from isaaclab.managers import RewardTermCfg as RewTerm
    from isaaclab.utils import configclass

    from isaaclab_tasks.core.velocity import mdp
    from isaaclab_tasks.core.velocity.velocity_env_cfg import LocomotionVelocityRoughEnvCfg, RewardsCfg

    height = robot["standing_height"]

    @configclass
    class Rewards(RewardsCfg):
        # Without a height term a legged robot can collect the alive bonus from a crouch.
        base_height_l2 = RewTerm(func=mdp.base_height_l2, weight=-30.0,
                                 params={"target_height": height, "sensor_cfg": None})

    robot_cfg = ArticulationCfg(
        prim_path="{ENV_REGEX_NS}/Robot",
        spawn=sim_utils.UsdFileCfg(
            usd_path=robot["usd_path"],
            activate_contact_sensors=True,
            rigid_props=PhysxRigidBodyCfg(disable_gravity=False, retain_accelerations=False, linear_damping=0.0,
                                          angular_damping=0.0, max_linear_velocity=1000.0,
                                          max_angular_velocity=1000.0, max_depenetration_velocity=1.0),
            articulation_props=[
                PhysxArticulationCfg(enabled_self_collisions=False, solver_position_iteration_count=4,
                                     solver_velocity_iteration_count=0),
                NewtonArticulationCfg(self_collision_enabled=False),
            ],
        ),
        init_state=ArticulationCfg.InitialStateCfg(pos=(0.0, 0.0, height + 0.03),
                                                   joint_pos=robot["default_joint_pos"], joint_vel={".*": 0.0}),
        soft_joint_pos_limit_factor=0.9,
        actuators={"legs": ImplicitActuatorCfg(joint_names_expr=[".*"], stiffness=robot["stiffness"],
                                               damping=robot["damping"], effort_limit_sim=robot["effort_limit"])},
    )

    @configclass
    class EnvCfg(LocomotionVelocityRoughEnvCfg):
        rewards: Rewards = Rewards()

        def __post_init__(self):
            super().__post_init__()
            newton_mjwarp = self.sim.physics.newton_mjwarp
            newton_mjwarp.solver_cfg.njmax = 80
            newton_mjwarp.solver_cfg.nconmax = 40
            self.sim.physics.default = newton_mjwarp
            self.scene.robot = robot_cfg
            self.scene.terrain.terrain_type = "plane"
            self.scene.terrain.terrain_generator = None
            self.scene.height_scanner = None
            self.observations.policy.height_scan = None
            self.curriculum.terrain_levels = None
            self.actions.joint_pos.scale = 0.25
            self.rewards.feet_air_time.params["sensor_cfg"].body_names = robot["feet_regex"]
            self.rewards.feet_air_time.weight = 0.25
            self.rewards.undesired_contacts = None
            self.rewards.flat_orientation_l2.weight = -2.5
            self.rewards.dof_torques_l2.weight = -0.0002
            self.rewards.track_lin_vel_xy_exp.weight = 1.5
            self.rewards.track_ang_vel_z_exp.weight = 0.75
            self.rewards.dof_acc_l2.weight = -2.5e-7
            self.rewards.action_rate_l2.weight = -0.005
            self.terminations.base_contact.params["sensor_cfg"].body_names = robot["base_body"]
            for term in ("add_base_mass", "base_com"):          # name the robot's own root body
                ev = getattr(self.events, term, None)
                if ev is not None and "asset_cfg" in ev.params:
                    ev.params["asset_cfg"].body_names = robot["base_body"]
            ev = getattr(self.events, "base_external_force_torque", None)
            if ev is not None and "asset_cfg" in ev.params:
                ev.params["asset_cfg"].body_names = robot["base_body"]

    EnvCfg.__name__ = f"{robot['name']}FlatEnvCfg"
    return EnvCfg


def _agent_cfg(robot):
    from isaaclab.utils import configclass

    from isaaclab_tasks.core.velocity.config.go2.agents.rsl_rl_ppo_cfg import UnitreeGo2FlatPPORunnerCfg

    @configclass
    class AgentCfg(UnitreeGo2FlatPPORunnerCfg):
        def __post_init__(self):
            super().__post_init__()
            self.experiment_name = f"simready_{robot['name'].lower()}_flat"

    return AgentCfg


_built = {}


def __getattr__(name):                       # PEP 562: build config classes on first use
    for r in robots():
        for suffix, make in (("FlatEnvCfg", _env_cfg), ("FlatPPORunnerCfg", _agent_cfg)):
            if name == f"{r['name']}{suffix}":
                if name not in _built:
                    _built[name] = make(r)
                return _built[name]
    raise AttributeError(name)


for _r in robots():
    if task_id(_r) not in gym.registry:
        gym.register(
            id=task_id(_r),
            entry_point="isaaclab.envs:ManagerBasedRLEnv",
            disable_env_checker=True,
            kwargs={"env_cfg_entry_point": f"{__name__}:{_r['name']}FlatEnvCfg",
                    "rsl_rl_cfg_entry_point": f"{__name__}:{_r['name']}FlatPPORunnerCfg",
                    "default_agent": "rsl_rl"},
        )
