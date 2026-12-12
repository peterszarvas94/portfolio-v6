import { solarSeed, chipPoint, globe } from "./forms.js";
import { paths, rayGrid } from "./schwarzschild.js";
import { rgbChannels, starCount } from "./scene-settings.js";
import { accents } from "./accents.js";
import { simulate } from "./simulation.js";
import {
  backdrop,
  sky,
  trace,
  ink,
  histogram,
  sprite,
  paint,
} from "./projection.js";
import { createHud } from "./hud.js";

const bytesPerDot = 8 * Float32Array.BYTES_PER_ELEMENT;
const seedWidth = 30;

// Put the base cloud first, then satellites, then the extra zoom detail.
// The secondary lens image shares its source grain with the preceding point.
function makeSeeds(grains, launchSites) {
  const data = new Float32Array(
    (grains.length + launchSites.length * 8) * seedWidth,
  );
  let offset = 0;
  function append(i) {
    const grain = grains[i];
    const { cloud, body } = solarSeed(grain);
    data.set(grain, offset);
    data.set(globe(grain, i).slice(0, 4), offset + 4);
    data.set(chipPoint(grain, i, false), offset + 8);
    data.set(chipPoint(grain, i, true), offset + 12);
    data.set(cloud, offset + 16);
    data.set(body, offset + 20);
    data.set(grains[i % 4 === 3 ? i - 1 : i], offset + 24);
    data[offset + 28] = i;
    data[offset + 29] = grains[i - (i % 4)][1] / (2 * Math.PI);
    offset += seedWidth;
  }
  for (let i = 0; i < grains.length; i++) if (i % 16 < 12) append(i);
  for (const site of launchSites) for (let i = 0; i < 8; i++) append(site);
  for (let i = 0; i < grains.length; i++) if (i % 16 >= 12) append(i);
  return data;
}

export function createRenderer(canvas, grains, launchSites, studies) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) throw Error("WebGL2 unavailable");

  function program(vertex, fragment, capture = false) {
    const result = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(result, shader);
      gl.deleteShader(shader);
    }
    if (capture)
      gl.transformFeedbackVaryings(
        result,
        ["position", "tint"],
        gl.INTERLEAVED_ATTRIBS,
      );
    gl.linkProgram(result);
    return result;
  }
  const simulation = program(
    simulate,
    `#version 300 es
    precision highp float;
    out vec4 pixel;
    void main() {pixel=vec4(0);}`,
    true,
  );
  const background = program(backdrop, sky);
  const contours = program(trace, ink);
  const dots = program(sprite, paint);
  const density = program(histogram, ink);
  for (const pass of [simulation, background, contours, dots, density]) {
    if (!gl.getProgramParameter(pass, gl.LINK_STATUS)) {
      const logs = gl
        .getAttachedShaders(pass)
        .map((shader) => gl.getShaderInfoLog(shader));
      throw Error([gl.getProgramInfoLog(pass), ...logs].join("\n"));
    }
    gl.uniformBlockBinding(pass, gl.getUniformBlockIndex(pass, "View"), 0);
  }
  const stars = gl.getUniformLocation(dots, "stars");
  function buffer(data, usage = gl.STATIC_DRAW) {
    const result = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, result);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return result;
  }
  function attributes(source, sizes, start = 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, source);
    const stride = sizes.reduce((n, size) => n + size, 0) * 4;
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i + start);
      gl.vertexAttribPointer(i + start, size, gl.FLOAT, false, stride, offset);
      offset += size * 4;
    });
  }
  function array(source, sizes = [4, 4]) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    attributes(source, sizes);
    return vao;
  }
  const baseCount = (grains.length * 3) / 4;
  const satelliteDots = launchSites.length * 8;
  const total = grains.length + satelliteDots;
  const origins = buffer(total * bytesPerDot, gl.DYNAMIC_COPY);
  const seeds = array(
    buffer(makeSeeds(grains, launchSites)),
    [4, 4, 4, 4, 4, 4, 4, 2],
  );
  attributes(origins, [4, 4], 8);
  const output = buffer(total * bytesPerDot, gl.DYNAMIC_COPY);
  const particles = array(output);
  const starField = array(
    buffer(new Float32Array(grains.slice(0, starCount).flat())),
    [4],
  );
  const accentBuffer = buffer(accents.byteLength, gl.DYNAMIC_DRAW);
  const highlights = array(accentBuffer);
  gl.bindVertexArray(null);
  const values = new Float32Array(36);
  const integers = new Int32Array(values.buffer);
  const uniforms = buffer(values.byteLength, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, uniforms);
  const colors = studies.map(({ color }) => rgbChannels(color));

  function texture(width, height, format, channels, type, data) {
    const map = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      format,
      width,
      height,
      0,
      channels,
      type,
      data,
    );
    return map;
  }
  texture(
    rayGrid.radiusSteps + 1,
    rayGrid.angleSteps + 1,
    gl.R32F,
    gl.RED,
    gl.FLOAT,
    paths,
  );
  gl.activeTexture(gl.TEXTURE1);
  const profile = texture(64, 2, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const plotBuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, plotBuffer);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    profile,
    0,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.useProgram(background);
  gl.uniform1i(gl.getUniformLocation(background, "profile"), 1);
  gl.disable(gl.DITHER);
  const hud = createHud(studies);
  const thumbnails = new WeakMap();
  let lastCount = 0;
  return {
    remove: hud.remove,
    snapshot() {
      gl.bindBuffer(gl.COPY_READ_BUFFER, output);
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, origins);
      gl.copyBufferSubData(
        gl.COPY_READ_BUFFER,
        gl.COPY_WRITE_BUFFER,
        0,
        0,
        lastCount * bytesPerDot,
      );
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
    },
    draw(
      target,
      {
        w,
        h,
        unit,
        particleSize,
        detail,
        index,
        time,
        state,
        view,
        mini,
        mix,
        center,
        accentCount,
        paused,
      },
    ) {
      // Body height changes on page navigation. The navigation tiles only
      // need new images when their own pixel dimensions change.
      if (mini) {
        const previous = thumbnails.get(target);
        if (
          previous?.width === target.width &&
          previous.height === target.height
        )
          return;
      }
      const { pointer, pulse, plot } = mini
        ? {}
        : hud.update(index, w, h, view, mix, paused);
      values.set([w, h, unit, particleSize, time, state, view.cy, view.sy]);
      integers.set([index, Number(mini), satelliteDots], 8);
      values[11] = mix;
      values.set(colors[index], 12);
      values[15] = view.sunTime;
      values.set(center, 16);
      values[18] = detail;
      integers[19] = baseCount;
      values.set([view.inflow, view.cp, view.sp, view.time], 20);
      if (!mini) {
        values.set(pointer, 24);
        values.set(pulse, 26);
      }
      values[30] = target.width / w;
      integers[31] = Number(!!plot);
      if (plot) values.set(plot, 32);
      gl.bindBuffer(gl.UNIFORM_BUFFER, uniforms);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, values);

      const count = mini
        ? baseCount
        : detail > 0
          ? total
          : baseCount + satelliteDots;
      if (!mini) lastCount = count;
      gl.useProgram(simulation);
      gl.bindVertexArray(seeds);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, output);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.endTransformFeedback();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.disable(gl.RASTERIZER_DISCARD);

      if (plot) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, plotBuffer);
        gl.viewport(0, 0, 64, 2);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(density);
        gl.bindVertexArray(particles);
        gl.drawArraysInstanced(gl.POINTS, 0, count, 2);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(
        0,
        canvas.height - target.height,
        target.width,
        target.height,
      );
      gl.disable(gl.BLEND);
      gl.useProgram(background);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (!mini) {
        gl.useProgram(contours);
        gl.drawArraysInstanced(
          gl.LINE_STRIP,
          0,
          257,
          [6, 12, 21, 20, 6, 3][index],
        );
      }
      gl.useProgram(dots);
      gl.uniform1i(stars, 1);
      gl.bindVertexArray(starField);
      gl.drawArrays(gl.POINTS, 0, starCount);
      gl.uniform1i(stars, 0);
      if (accentCount) {
        gl.bindBuffer(gl.ARRAY_BUFFER, accentBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, accents, 0, accentCount * 8);
        gl.bindVertexArray(highlights);
        gl.drawArrays(gl.POINTS, 0, accentCount);
      }
      gl.bindVertexArray(particles);
      gl.drawArrays(gl.POINTS, 0, count);
      // Reuse the main context for all six static thumbnails. Only transfer
      // the finished pixels; the main frame is drawn last before presentation.
      if (mini) {
        const bitmap = target.getContext("bitmaprenderer");
        if (!bitmap) return;
        const size = { width: target.width, height: target.height };
        thumbnails.set(target, size);
        createImageBitmap(canvas, 0, 0, size.width, size.height).then(
          (image) => {
            if (thumbnails.get(target) === size)
              bitmap.transferFromImageBitmap(image);
            else image.close();
          },
          () => thumbnails.delete(target),
        );
      }
    },
  };
}
