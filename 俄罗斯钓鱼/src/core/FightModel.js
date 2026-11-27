// 俄罗斯钓鱼网页小游戏 · 核心引擎
// P0：底钓（半挂机主力）+ 张力引擎 + 摆头(张力骤降) + 星鱼/蓝鱼稀有度
// 纯逻辑层，不依赖 DOM，便于单独测试。

export const FISH = {
  bream: {
    id: 'bream',
    name: '欧鳊',
    // 重量分档（kg）
    trophyThreshold: 1.0,   // 达标
    starThreshold: 4.2,     // 星鱼（比较罕见）
    blueThreshold: 7.0,     // 蓝鱼（很罕见/世界罕见）
    maxWeight: 10.0,        // 生理极限
  },
};

// 稀有度档位
export const RARITY = {
  COMMON: 'common',   // 达标（普通）
  STAR: 'star',       // 星鱼（稀有）
  BLUE: 'blue',       // 蓝鱼（超级稀有）
};

// 根据重量判断稀有度
export function rarityOf(fishId, weight) {
  const f = FISH[fishId];
  if (weight >= f.blueThreshold) return RARITY.BLUE;
  if (weight >= f.starThreshold) return RARITY.STAR;
  if (weight >= f.trophyThreshold) return RARITY.COMMON;
  return 'undersized'; // 未达标
}

// 重量抽样：底钓欧鳊。设计成符合"星鱼约10分钟、蓝鱼约1小时"的分布
// 这里用对数正态近似，让达标占大多数，星鱼稀少，蓝鱼极稀少。
export function sampleWeight(fishId, rng = Math.random) {
  const f = FISH[fishId];
  const r = rng();
  let w;
  // 蓝鱼 ~0.4%（约1小时一条）；星鱼 ~2.5%（约10分钟一条）；其余普通
  if (r < 0.004) {
    w = f.blueThreshold + rng() * (f.maxWeight - f.blueThreshold) * 0.7;
  } else if (r < 0.004 + 0.025) {
    w = f.starThreshold + rng() * (f.blueThreshold - f.starThreshold) * 0.8;
  } else {
    w = 0.8 + rng() * 1.4;
  }
  return Math.min(f.maxWeight, Math.max(0.5, w));
}

// 鱼的搏斗状态机
export const FISH_STATE = {
  CRUISE: 'cruise',     // 巡游
  RUN: 'run',           // 冲刺
  TURN: 'turn',         // 摆头（方向反转 → 张力骤降）
  FATIGUE: 'fatigue',   // 疲劳
};

export class FightModel {
  constructor(opts = {}) {
    // 装备参数（底钓默认，宽松，不易断线）
    this.gear = {
      lineStrength: opts.lineStrength ?? 8.0,    // 引线拉力 kg
      rodStrength: opts.rodStrength ?? 10.0,     // 竿承载 kg
      reelDragMax: opts.reelDragMax ?? 6.0,      // 摩擦最大 kg
      ...(opts.gear || {}),
    };
    // 最弱环 = min(线, 竿, 摩擦) —— 底钓默认不断线，除非锁轮
    this.reset(opts.fishWeight ?? 2.0, opts.fishId ?? 'bream');
  }

  reset(weight, fishId = 'bream') {
    this.fishId = fishId;
    this.weight = weight;
    this.rarity = rarityOf(fishId, weight);
    this.tension = 0;        // 当前张力 0~100（相对最弱环的百分比）
    this.progress = 0;       // 回收进度 0~100
    this.fatigue = 0;        // 鱼疲劳 0~100
    this.state = FISH_STATE.CRUISE;
    this.stateTimer = 1.5 + Math.random() * 2;
    this.headShakeTimer = 0;
    this.headShaking = false;
    this.drag = 15;          // 摩擦档 0~29（底钓默认不用锁轮）
    this.locked = false;
    this.lineOut = 0;        // 已出线长度
    this.lineCapacity = 60;  // 线杯容量（m），TODO 可扩展
    this.result = null;      // { status, reason }
  }

  // 最弱环拉力（kg）
  get weakestLink() {
    return Math.min(
      this.gear.lineStrength,
      this.gear.rodStrength,
      this.locked ? 9999 : this.gear.reelDragMax // 锁轮时摩擦不再限制
    );
  }

  // 每帧更新，dt 秒
  update(dt, input) {
    if (this.result) return this.result;

    // 1. 鱼的状态机推进
    this.stateTimer -= dt;
    if (this.stateTimer <= 0) {
      this.advanceState();
    }

    // 2. 鱼的基础拉力（随状态和疲劳变化）
    let fishPull = this.weight * this.statePullFactor() * (1 - this.fatigue / 180);

    // 3. 摆头处理：方向反转 → 张力骤降（这是关键，玩家抢收线）
    let turnDrop = 0;
    if (this.headShaking) {
      this.headShakeTimer -= dt;
      // 摆头期间张力骤降（线松）
      turnDrop = fishPull * 0.7;
      if (this.headShakeTimer <= 0) this.headShaking = false;
    }

    // 4. 玩家收线拉力
    let playerPull = 0;
    if (input.reeling) {
      playerPull = 2.5; // 收线产生的张力
      // 收线回收进度
      this.progress += dt * 8 * (1 + this.fatigue / 150);
    }

    // 5. 摩擦出线吸收（底钓默认不锁轮，张力超摩擦则出线卸力）
    let absorb = 0;
    if (this.locked) {
      absorb = 0; // 锁轮：无缓冲
    } else {
      const potential = fishPull + playerPull - turnDrop;
      if (potential > this.drag) {
        absorb = potential - this.drag; // 出线卸掉超额部分
        this.lineOut += absorb * dt * 3; // 出线
      }
    }

    // 6. 总张力（相对最弱环的百分比）
    const raw = fishPull + playerPull - turnDrop - absorb;
    this.tension = Math.max(0, Math.min(100, (raw / this.weakestLink) * 100));

    // 7. 疲劳推进（高张力时鱼更快累）
    if (this.tension > 40) {
      this.fatigue = Math.min(100, this.fatigue + dt * 6);
    } else {
      this.fatigue = Math.max(0, this.fatigue - dt * 1.5);
    }

    // 8. 进度自然回退（鱼挣扎时）
    if (!input.reeling && this.tension > 30) {
      this.progress = Math.max(0, this.progress - dt * 2);
    }

    // 9. 判定
    // 断线：张力超最弱环持续（底钓极少触发，除非锁轮 + 大鱼）
    if (this.tension >= 100) {
      this.overTensionTime = (this.overTensionTime || 0) + dt;
      if (this.overTensionTime > 0.3) {
        this.result = { status: 'BROKEN', reason: '线承受不住，断了' };
      }
    } else {
      this.overTensionTime = 0;
    }

    // 脱钩：长时间线太松
    if (this.tension < 3) {
      this.slackTime = (this.slackTime || 0) + dt;
      if (this.slackTime > 3) {
        this.result = { status: 'LOST', reason: '线太松，鱼脱钩了' };
      }
    } else {
      this.slackTime = 0;
    }

    // 上岸
    if (this.progress >= 100) {
      this.result = {
        status: 'LANDED',
        weight: this.weight,
        rarity: this.rarity,
        fishId: this.fishId,
      };
    }

    return this.result;
  }

  statePullFactor() {
    switch (this.state) {
      case FISH_STATE.RUN: return 1.6;
      case FISH_STATE.TURN: return 0.6; // 摆头时鱼发力方向变化，持续拉力略降
      case FISH_STATE.FATIGUE: return 0.4;
      default: return 1.0;
    }
  }

  advanceState() {
    const r = Math.random();
    if (this.fatigue > 70) {
      this.state = FISH_STATE.FATIGUE;
      this.stateTimer = 2 + r * 2;
      return;
    }
    if (this.state === FISH_STATE.CRUISE) {
      // 巡游 → 冲刺 或 摆头
      if (r < 0.5) {
        this.state = FISH_STATE.RUN;
        this.stateTimer = 1.5 + r * 2;
      } else {
        this.triggerHeadShake();
      }
    } else if (this.state === FISH_STATE.RUN) {
      // 冲刺结束 → 摆头 或 回巡游
      if (r < 0.6) this.triggerHeadShake();
      else { this.state = FISH_STATE.CRUISE; this.stateTimer = 1 + r * 1.5; }
    } else if (this.state === FISH_STATE.TURN) {
      this.state = FISH_STATE.CRUISE;
      this.stateTimer = 1 + r * 1.5;
    } else {
      this.state = FISH_STATE.CRUISE;
      this.stateTimer = 1.5 + r * 2;
    }
  }

  triggerHeadShake() {
    this.state = FISH_STATE.TURN;
    this.headShaking = true;
    this.headShakeTimer = 0.25; // 0.25 秒的"线松"窗口
    this.stateTimer = 0.3;
  }

  setDrag(d) {
    this.drag = Math.max(0, Math.min(29, d));
  }
  toggleLock() {
    this.locked = !this.locked;
  }
}
