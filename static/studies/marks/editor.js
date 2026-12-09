const form = document.querySelector('form');
const preview = document.querySelector('figure > img');
const samples = document.querySelectorAll('.samples img');
const tabIcon = document.querySelector('link[rel=icon]');
const source = await fetch(preview.src);
if (!source.ok) throw new Error('Logo could not be loaded');
const logo = new DOMParser().parseFromString(await source.text(), 'image/svg+xml').documentElement;
const group = logo.querySelector('g');
const [outer, inner] = group.querySelectorAll('circle');
const center = inner.cloneNode(false);
center.removeAttribute('stroke');
center.removeAttribute('stroke-width');
inner.after(center);
const code = document.querySelector('#code');
const status = document.querySelector('#status');

function render() {
  const controls = form.elements;
  const holeRadius = controls.hole.valueAsNumber;
  const innerWidth = controls.inner.valueAsNumber;
  const outerWidth = controls.outer.valueAsNumber;
  // Draw overlapping discs to keep adjoining colors seamless at favicon sizes.
  for (const [disc, radius, color] of [
    [outer, holeRadius + innerWidth + outerWidth, controls.outerColor.value],
    [inner, holeRadius + innerWidth, controls.innerColor.value],
    [center, holeRadius, controls.centerColor.value],
  ]) {
    disc.setAttribute('r', radius);
    disc.setAttribute('fill', color);
    disc.removeAttribute('stroke');
    disc.removeAttribute('stroke-width');
  }
  logo.querySelector('rect').setAttribute('fill', controls.background.value);
  logo.querySelector('path').setAttribute('stroke', controls.corners.value);
  const favicon = logo.cloneNode(true);
  favicon.querySelector('path').remove();
  const uri = svg => 'data:image/svg+xml,' + encodeURIComponent(svg.outerHTML);
  preview.src = uri(logo);
  tabIcon.href = uri(favicon);
  for (const sample of samples) sample.src = tabIcon.href;
  for (const output of form.querySelectorAll('output')) {
    output.value = controls[output.htmlFor.value].value;
  }
  code.value = `Copperline logo:\n${logo.outerHTML}\n\nCopperline favicon:\n${favicon.outerHTML}`;
  code.hidden = true;
  status.textContent = '';
}

form.addEventListener('input', render);
render();
form.hidden = false;

document.querySelector('#copy').addEventListener('click', async event => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(code.value);
  } catch {
    // The tailnet HTTP preview cannot use the secure Clipboard API.
    code.hidden = false;
    code.select();
    if (!document.execCommand('copy')) {
      status.textContent = 'Select and copy the setup code.';
      return;
    }
    code.hidden = true;
    button.focus();
  }
  status.textContent = 'Copied.';
});
