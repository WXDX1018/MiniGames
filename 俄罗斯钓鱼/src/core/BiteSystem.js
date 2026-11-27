// 底钓咬钩系统：抛竿 → 等待 → 鱼咬钩（含新手保底 + 等待上限）
// 半挂机：抛竿后自动等待，咬钩时给信号，玩家收线进入搏鱼。

export class BiteSystem {
  constructor(opts = {}) {
    this.maxWait = opts.maxWait ?? 20;   // 等待硬上限（秒）
    this.guarantee = opts.guarantee ?? 3; // 新手前 N 竿保底必中
    this.castCount = 0;
    this.waitTime = 0;
    this.biteRate = opts.biteRate ?? 0.25; // 每秒咬钩概率 λ
    this.active = false;
  }

  // 抛竿：开始等待
  cast() {
    this.active = true;
    this.waitTime = 0;
    this.castCount++;
  }

  // 每帧推进，返回是否咬钩
  update(dt) {
    if (!this.active) return false;
    this.waitTime += dt;

    // 保底：前 guarantee 竿在 5 秒内必中
    if (this.castCount <= this.guarantee && this.waitTime >= 5) {
      this.active = false;
      return true;
    }

    // 硬上限：超过 maxWait 必中
    if (this.waitTime >= this.maxWait) {
      this.active = false;
      return true;
    }

    // 正常概率咬钩
    if (Math.random() < this.biteRate * dt) {
      this.active = false;
      return true;
    }
    return false;
  }

  reset() {
    this.castCount = 0;
    this.waitTime = 0;
    this.active = false;
  }
}
