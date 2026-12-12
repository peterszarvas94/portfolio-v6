// The optical scale lives in screen space; the model and its contours zoom
// independently inside it. All motion uses the simulation clock, including taps.
const polar = (degrees, r) => {
  const a = (degrees * Math.PI) / 180;
  return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
};
function ticks() {
  const paths = [];
  for (let a = 0; a < 360; a += 2) {
    const length = a % 30 === 0 ? 11 : a % 10 === 0 ? 6 : 2;
    paths.push(`M${polar(a, 184)}L${polar(a, 184 + length)}`);
  }
  return paths.join("");
}
function arc(from, to, r) {
  return `M${polar(from, r)}A${r} ${r} 0 0 1 ${polar(to, r)}`;
}

export function createHud(studies) {
  const canvas = document.querySelector("#scene");
  const hud = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  hud.classList.add("optics");
  hud.setAttribute("aria-hidden", "true");
  hud.innerHTML = `
    <g class="dial">
      <circle r="179" opacity=".26"/>
      <circle r="153" stroke-dasharray="1 9" opacity=".34"/>
      <path class="bearing" d="${ticks()}" opacity=".64"/>
      <path d="${arc(210, 253, 199)}${arc(287, 330, 199)}${arc(28, 57, 199)}${arc(123, 152, 199)}" opacity=".5"/>
      <path d="${arc(226, 238, 199)}${arc(288, 312, 199)}${arc(141, 147, 199)}" stroke-width="3"/>
      <path class="sweep" d="${arc(0, 35, 169)}${arc(180, 193, 169)}" stroke-width="2"/>
      <path class="index" d="M-5 -199h10l-5 8ZM-208 -4v8l7 -4ZM208 -4v8l-7 -4Z"/>
    </g>
    ${["AZ", "EL"]
      .map(
        (label) => `<g class="readout">
          <path opacity=".6"/>
          <circle r="3"/>
          <text y="-7">${label} <tspan/></text>
        </g>`,
      )
      .join("")}
    <g class="tape">
      <path d="M0 -70v140 M-5 -70v140" stroke-dasharray="1 6" stroke-width="5"/>
      <path d="M-5 -70v140" stroke-dasharray="1 34" stroke-width="14"/>
      <path class="index" d="M-22 -4l6 4 -6 4Z"/>
    </g>
    <g class="identity"><text/><text y="18"/></g>
    <g class="orientation">
      <circle r="53" opacity=".36" stroke-dasharray="1 5"/>
      <path d="M-59 0h9m100 0h9M0 -59v9m0 100v9" opacity=".72"/>
      <g class="axes">${["X", "Y", "Z"].map((axis) => `<g><path/><text>${axis}</text></g>`).join("")}</g>
    </g>
    <g class="profile">
      <path d="M-64 -34v-6h8m112 0h8v6M-64 34v6h8m112 0h8v-6M-64 0H64" opacity=".5"/>
      <text x="-64" y="-51">DENSITY</text>
      <text x="32" y="-51">X / Y</text>
    </g>`;
  canvas.after(hud);
  const find = (selector) => hud.querySelector(selector);
  const dial = find(".dial");
  const sweep = find(".sweep");
  const bearing = find(".bearing");
  const tape = find(".tape");
  const axes = find(".axes");
  const identity = find(".identity");
  const profile = find(".profile");
  const stage = canvas.closest(".stage");
  const readings = [...hud.querySelectorAll(".readout")];
  const azimuth = readings[0].querySelector("tspan");
  const elevation = readings[1].querySelector("tspan");
  // The field owns pointer capture while dragging, including outside the canvas.
  const field = canvas.parentElement;
  const events = new AbortController();
  const { signal } = events;
  const pointer = [-10000, -10000];
  const pulse = [0, 0, -10, 0];
  let clock = 0;
  function aim(event) {
    if (!event.isPrimary) return;
    const bounds = canvas.getBoundingClientRect();
    pointer[0] = event.clientX - bounds.left - bounds.width / 2;
    pointer[1] = event.clientY - bounds.top - bounds.height / 2;
  }
  field.addEventListener("pointermove", aim, { signal });
  field.addEventListener("pointerleave", () => pointer.fill(-10000), {
    signal,
  });
  field.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      aim(event);
      pulse.splice(0, 4, ...pointer, clock, 1);
    },
    { signal },
  );
  function release(event) {
    if (!event.isPrimary) return;
    pulse[3] = 0;
    if (event.pointerType !== "mouse") pointer.fill(-10000);
  }
  field.addEventListener("lostpointercapture", release, { signal });

  function place(node, x, y, extra = "") {
    node.setAttribute("transform", `translate(${x} ${y}) ${extra}`);
  }
  function write(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }
  let width, height, expanded, plot;
  let instruments = false;
  return {
    remove() {
      events.abort();
      hud.remove();
    },
    update(index, w, h, view, mix, paused) {
      const { time, yaw, cy, sy, cp, sp, state } = view;
      clock = time;
      if (paused) {
        pointer.fill(-10000);
        pulse[2] = -10;
      }
      if (
        width !== w ||
        height !== h ||
        expanded !== stage.hasAttribute("data-full")
      ) {
        width = w;
        height = h;
        expanded = stage.hasAttribute("data-full");
        const stacked = expanded && w >= 320 && h > w + 230;
        const wide = expanded && w > 900 && h > 460 && w > h * 1.65;
        hud.classList.toggle("stacked", stacked);
        instruments = wide || stacked;
        axes.parentElement.style.display = instruments ? "" : "none";
        identity.style.display = instruments ? "" : "none";
        plot = stacked ? [w - 95, h - 62] : wide ? [w - 140, h / 2] : null;
        profile.style.display = plot ? "" : "none";
        if (plot) place(profile, ...plot);
        const radius = Math.min(w, h) * 0.44;
        place(dial, w / 2, h / 2, `scale(${radius / 200})`);
        place(tape, w - 24, h / 2);
        place(axes.parentElement, stacked ? 77 : 140, stacked ? h - 67 : h / 2);
        place(identity, stacked ? 24 : 32, 32);
        const offset = Math.min(w * 0.37, radius * 1.28 + 80);
        for (const [i, node] of readings.entries()) {
          if (stacked) {
            place(node, w - 24, 39 + i * 18);
            node.querySelector("text").setAttribute("text-anchor", "end");
            continue;
          }
          const side = i ? 1 : -1;
          const x = radius * 0.72 - offset;
          const y = -radius * 0.19;
          place(node, w / 2 + side * offset, h / 2 + side * radius * 0.83);
          node.firstElementChild.setAttribute(
            "d",
            `M0 0H${side * (x - y)}L${side * x} ${side * y}`,
          );
          place(node.querySelector("circle"), side * x, side * y);
          node
            .querySelector("text")
            .setAttribute("text-anchor", i ? "end" : "start");
        }
      }
      const az = ((((yaw * 180) / Math.PI) % 360) + 360) % 360;
      const el = (Math.asin(sp) * 180) / Math.PI;
      bearing.setAttribute("transform", `rotate(${-az})`);
      sweep.setAttribute("transform", `rotate(${time * 21})`);
      place(tape.lastElementChild, 0, (-el / 90) * 70);
      write(azimuth, `${az.toFixed(1).padStart(5, "0")}°`);
      write(elevation, `${el >= 0 ? "+" : ""}${el.toFixed(1)}°`);
      if (instruments) {
        const study = studies[index];
        write(identity.firstElementChild, study.type.toUpperCase());
        write(
          identity.lastElementChild,
          study.modes[Number(state > 0.5)].toUpperCase(),
        );
        const directions = [
          [cy, sy * sp, -sy * cp],
          [0, -cp, -sp],
          [sy, -cy * sp, cy * cp],
        ];
        for (const [i, [x, y, z]] of directions.entries()) {
          const axis = axes.children[i];
          const overlaps = directions.some(
            ([u, v, d]) => d > z && Math.hypot(u - x, v - y) < 0.32,
          );
          axis.lastElementChild.style.opacity =
            overlaps || Math.abs(z) > 0.96 ? 0 : 1;
          axis.firstElementChild.setAttribute("d", `M0 0L${x * 32} ${y * 32}`);
          place(axis.lastElementChild, x * 44, y * 44);
        }
      }
      hud.style.opacity = 0.45 + mix * 0.55;
      return { pointer, pulse, plot };
    },
  };
}
