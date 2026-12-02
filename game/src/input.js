// Keyboard + mouse input. Keyboard state is polled each frame; mouse
// clicks are delivered to registered rectangular buttons.
export function createInput(canvas) {
  const keys = new Set();
  const buttons = [];
  let mouse = { x: 0, y: 0, clicked: false };

  function code(e) {
    return e.code;
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(code(e));
  });
  window.addEventListener('keyup', (e) => keys.delete(code(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    mouse.clicked = true;
  });

  return {
    // Frame-polled driving state.
    driving() {
      return {
        up: keys.has('ArrowUp') || keys.has('KeyW'),
        down: keys.has('ArrowDown') || keys.has('KeyS'),
        left: keys.has('ArrowLeft') || keys.has('KeyA'),
        right: keys.has('ArrowRight') || keys.has('KeyD'),
        handbrake: keys.has('Space'),
      };
    },
    pressed(codeName) {
      if (keys.has(codeName)) {
        keys.delete(codeName);
        return true;
      }
      return false;
    },
    // Buttons: {x, y, w, h, label, onClick}. Drawn by render, hit-tested here.
    registerButtons(list) {
      buttons.length = 0;
      for (const b of list) buttons.push(b);
    },
    pollClicks() {
      if (!mouse.clicked) return;
      mouse.clicked = false;
      for (const b of buttons) {
        if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) {
          b.onClick();
          return;
        }
      }
    },
    mousePos() {
      return { x: mouse.x, y: mouse.y };
    },
  };
}
