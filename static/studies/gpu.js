import { solarSeed, chipPoint, globe } from "./forms.js";
import { paths } from "./schwarzschild.js";
import { shader } from "./gpu-shader.js";
import { rgbChannels, starCount } from "./scene-settings.js";
import { accents } from "./accents.js";
import { createHud } from "./hud.js";

export async function createRenderer(grains, launchSites, studies, onFailure) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  try {
    const format = navigator.gpu.getPreferredCanvasFormat();
    const module = device.createShaderModule({ code: shader });
    const primitive = { topology: "triangle-strip" };
    // Let halos add light, but cap the buildup in dense particle cores.
    const blendChannel = { srcFactor: "one", dstFactor: "one-minus-src-alpha" };
    const targets = [
      { format, blend: { color: blendChannel, alpha: blendChannel } },
    ];
    const [compute, sprites, sky, contours] = await Promise.all([
      device.createComputePipelineAsync({
        layout: "auto",
        compute: { module, entryPoint: "simulate" },
      }),
      device.createRenderPipelineAsync({
        layout: "auto",
        primitive,
        vertex: { module, entryPoint: "sprite" },
        fragment: { module, entryPoint: "paint", targets },
      }),
      device.createRenderPipelineAsync({
        layout: "auto",
        vertex: { module, entryPoint: "backdrop" },
        fragment: { module, entryPoint: "sky", targets: [{ format }] },
      }),
      device.createRenderPipelineAsync({
        layout: "auto",
        primitive: { topology: "line-strip" },
        vertex: { module, entryPoint: "trace" },
        fragment: { module, entryPoint: "ink", targets },
      }),
    ]);

    function upload(data) {
      const buffer = device.createBuffer({
        size: data.byteLength,
        usage: GPUBufferUsage.STORAGE,
        mappedAtCreation: true,
      });
      new Float32Array(buffer.getMappedRange()).set(data);
      buffer.unmap();
      return buffer;
    }
    // Coastlines and circuit traces are baked once; animation is WGSL.
    const satelliteDots = launchSites.length * 8;
    const data = new Float32Array((grains.length + launchSites.length) * 24);
    grains.forEach((g, i) => {
      const offset = i * 24;
      data.set(g, offset);
      data.set(globe(g, i).slice(0, 4), offset + 4);
      data.set(chipPoint(g, i, false), offset + 8);
      data.set(chipPoint(g, i, true), offset + 12);
      const { cloud, body } = solarSeed(g);
      data.set(cloud, offset + 16);
      data.set(body, offset + 20);
    });
    launchSites.forEach((site, i) => {
      data.copyWithin((grains.length + i) * 24, site * 24, (site + 1) * 24);
    });
    const seeds = upload(data),
      rays = upload(paths);
    const bytesPerDot = 32;
    const profile = device.createBuffer({
      size: 2 * 64 * Uint32Array.BYTES_PER_ELEMENT,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const accentBuffer = device.createBuffer({
      size: accents.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const baseCount = (grains.length * 3) / 4;
    const origins = device.createBuffer({
      size: (grains.length + satelliteDots) * bytesPerDot,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const values = new Float32Array(36),
      integers = new Uint32Array(values.buffer);
    const uniforms = device.createBuffer({
      size: values.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const colors = studies.map(({ color }) => rgbChannels(color));
    function group(pipeline, bindings) {
      return device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: bindings.map(([binding, buffer]) => ({
          binding,
          resource: { buffer },
        })),
      });
    }
    function stream(count) {
      const dots = device.createBuffer({
        size: count * bytesPerDot,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      });
      return {
        dots,
        count,
        simulation: group(compute, [
          [0, uniforms],
          [1, seeds],
          [2, rays],
          [3, origins],
          [4, dots],
          [7, profile],
        ]),
        rendering: group(sprites, [
          [0, uniforms],
          [1, seeds],
          [5, dots],
          [6, accentBuffer],
        ]),
      };
    }
    const main = stream(grains.length + satelliteDots),
      thumbnails = stream(grains.length / 2),
      background = group(sky, [
        [0, uniforms],
        [8, profile],
      ]),
      lines = group(contours, [
        [0, uniforms],
        [2, rays],
      ]);
    const hud = createHud(studies);
    const contexts = new Map();
    let active = true;
    function fail(reason) {
      if (!active) return;
      active = false;
      hud.remove();
      for (const context of contexts.values()) context.unconfigure();
      device.destroy();
      onFailure(reason);
    }
    device.lost.then((info) => fail(info.message));
    device.addEventListener("uncapturederror", (event) =>
      fail(event.error.message),
    );
    return {
      snapshot() {
        const encoder = device.createCommandEncoder();
        encoder.copyBufferToBuffer(main.dots, 0, origins, 0, main.dots.size);
        device.queue.submit([encoder.finish()]);
      },
      draw(
        canvas,
        {
          w,
          h,
          unit,
          particleSize,
          detail,
          index,
          time,
          state,
          view: camera,
          mini,
          mix,
          center,
          accentCount,
          paused,
        },
      ) {
        try {
          if (!contexts.has(canvas)) {
            const ctx = canvas.getContext("webgpu");
            if (!ctx) throw Error("WebGPU canvas unavailable");
            contexts.set(canvas, ctx);
            ctx.configure({ device, format });
          }
          const stream = mini ? thumbnails : main;
          values.set([
            w,
            h,
            unit,
            particleSize,
            time,
            state,
            camera.cy,
            camera.sy,
          ]);
          integers[8] = index;
          integers[9] = Number(mini);
          integers[10] = satelliteDots;
          values[11] = mix;
          values.set(colors[index], 12);
          values[15] = camera.sunTime;
          values.set(center, 16);
          values[18] = detail;
          integers[19] = baseCount;
          values[20] = camera.inflow;
          values[21] = camera.cp;
          values[22] = camera.sp;
          integers[23] = accentCount;
          if (!mini) {
            const { pointer, pulse, plot } = hud.update(
              index,
              w,
              h,
              camera,
              mix,
              paused,
            );
            values.set(
              [camera.time, canvas.width / w, ...pointer, ...pulse],
              24,
            );
            integers[32] = Number(!!plot);
            if (plot) values.set(plot, 34);
          }
          if (accentCount)
            device.queue.writeBuffer(
              accentBuffer,
              0,
              accents,
              0,
              accentCount * 8,
            );
          device.queue.writeBuffer(uniforms, 0, values);
          const encoder = device.createCommandEncoder();
          if (!mini && integers[32]) encoder.clearBuffer(profile);
          const simulation = encoder.beginComputePass();
          simulation.setPipeline(compute);
          simulation.setBindGroup(0, stream.simulation);
          const count =
            mini || detail > 0 ? stream.count : baseCount + satelliteDots;
          simulation.dispatchWorkgroups(Math.ceil(count / 64));
          simulation.end();
          const view = contexts.get(canvas).getCurrentTexture().createView();
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view,
                loadOp: "clear",
                storeOp: "store",
                clearValue: [0, 0, 0, 0],
              },
            ],
          });
          pass.setPipeline(sky);
          pass.setBindGroup(0, background);
          pass.draw(3);
          if (!mini) {
            pass.setPipeline(contours);
            pass.setBindGroup(0, lines);
            pass.draw(257, [6, 12, 21, 20, 6, 3][index]);
          }
          pass.setPipeline(sprites);
          pass.setBindGroup(0, stream.rendering);
          pass.draw(4, starCount + accentCount + count);
          pass.end();
          device.queue.submit([encoder.finish()]);
        } catch (error) {
          fail(error.message);
        }
      },
    };
  } catch (error) {
    device.destroy();
    throw error;
  }
}
