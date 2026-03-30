export class ScreenEffects {
  constructor(scene) {
    this.scene = scene;
  }

  /**
   * Kill shake - strong
   */
  killShake() {
    this.scene.cameras.main.shake(300, 0.008);
  }

  /**
   * Cut shake - medium
   */
  cutShake() {
    this.scene.cameras.main.shake(150, 0.004);
  }

  /**
   * Deflect shake - light
   */
  deflectShake() {
    this.scene.cameras.main.shake(100, 0.003);
  }

  /**
   * Death flash
   */
  deathFlash(color = '#ff0000') {
    const c = Phaser.Display.Color.HexStringToColor(color);
    this.scene.cameras.main.flash(150, c.red, c.green, c.blue);
  }

  /**
   * Slow motion effect for dramatic kills
   */
  slowMotion(duration = 300) {
    this.scene.time.timeScale = 0.3;
    this.scene.time.delayedCall(duration, () => {
      this.scene.time.timeScale = 1;
    });
  }
}
