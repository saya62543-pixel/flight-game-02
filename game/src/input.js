// Keyboard and mouse: mouse position steers (bank + climb), keys trim the
// throttle and bank, Shift boosts. One-shot keys (camera, sound, restart)
// are reported through a small event queue main.js drains each frame.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false };
  const pressed = [];

  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) pressed.push(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('mouseleave', () => { mouse.active = false; });
  canvas.addEventListener('mousedown', () => pressed.push('MouseDown'));

  const down = (...codes) => codes.some(c => keys.has(c));

  return {
    drainPressed() { return pressed.splice(0, pressed.length); },
    read() {
      let bank = 0, climb = 0;
      if (down('KeyA', 'ArrowLeft')) bank -= 1;
      if (down('KeyD', 'ArrowRight')) bank += 1;
      if (down('ArrowUp')) climb += 1;
      if (down('ArrowDown')) climb -= 1;
      if (mouse.active && Math.abs(mouse.x) > 0.06) bank += mouse.x * 1.15;
      if (mouse.active && Math.abs(mouse.y) > 0.08) climb += -mouse.y * 1.05;
      let throttleDelta = 0;
      if (down('KeyW')) throttleDelta += 1;
      if (down('KeyS')) throttleDelta -= 1;
      return {
        bank: Math.max(-1, Math.min(1, bank)),
        climb: Math.max(-1, Math.min(1, climb)),
        throttleDelta,
        boost: down('ShiftLeft', 'ShiftRight'),
      };
    },
  };
}
