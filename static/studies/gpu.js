import { solarSeed, chipPoint, globe } from "./forms.js";
import { paths } from "./schwarzschild.js";
import { shader } from "./gpu-shader.js";
import { rgbChannels } from "./scene-settings.js";

export async function createRenderer(grains, crew, studies, onFailure) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  try {
    const format = navigator.gpu.getPreferredCanvasFormat();
    const module = device.createShaderModule({ code: shader });
    const primitive = { topology: "triangle-strip" };
    const blendChannel = { srcFactor: "one", dstFactor: "one-minus-src-alpha" };
    const targets = [
      { format, blend: { color: blendChannel, alpha: blendChannel } },
    ];
    const [compute, sprites, sky] = await Promise.all([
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
    // Coastlines, satellite crews and circuit traces are baked once; animation is WGSL.
    const data = new Float32Array(grains.length * 32);
    grains.forEach((g, i) => {
      const offset = i * 32,
        satellite = crew[i];
      data.set(g, offset);
      data.set(globe(g, i, 0, false).slice(0, 4), offset + 4);
      if (satellite)
        data.set(
          globe(grains[satellite.site], satellite.site, 0, false).slice(0, 3),
          offset + 8,
        );
      data.set(
        satellite
          ? [
              satellite.corner,
              satellite.delay,
              satellite.brightness,
              satellite.route,
            ]
          : [-1, 0, 0, 0],
        offset + 12,
      );
      data.set(chipPoint(g, i, false), offset + 16);
      data.set(chipPoint(g, i, true), offset + 20);
      const { cloud, body } = solarSeed(g);
      data.set(cloud, offset + 24);
      data.set(body, offset + 28);
    });
    const seeds = upload(data),
      rays = upload(paths);
    const destinations = device.createBuffer({
      size: crew.filter(Boolean).length * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const bytesPerDot = 32;
    const baseCount = (grains.length * 3) / 4;
    const origins = device.createBuffer({
      size: grains.length * bytesPerDot,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const values = new Float32Array(24),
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
          [6, destinations],
        ]),
        rendering: group(sprites, [
          [0, uniforms],
          [5, dots],
        ]),
      };
    }
    const main = stream(grains.length),
      thumbnails = stream(grains.length / 2),
      background = group(sky, [[0, uniforms]]);
    const contexts = new Map();
    let active = true;
    function fail(reason) {
      if (!active) return;
      active = false;
      for (const context of contexts.values()) context.unconfigure();
      device.destroy();
      onFailure(reason);
    }
    device.lost.then((info) => fail(info.message));
    device.addEventListener("uncapturederror", (event) =>
      fail(event.error.message),
    );
    return {
      setLandings(indices) {
        device.queue.writeBuffer(destinations, 0, indices);
      },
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
          yaw,
          pitch,
          mini,
          recallAt,
          inflow,
          mix,
          center,
        },
      ) {
        try {
          if (!contexts.has(canvas)) {
            const ctx = canvas.getContext("webgpu");
            if (!ctx) throw Error("WebGPU canvas unavailable");
            contexts.set(canvas, ctx);
            ctx.configure({ device, format, alphaMode: "premultiplied" });
          }
          const stream = mini ? thumbnails : main;
          values.set([w, h, unit, particleSize, time, state, yaw, pitch]);
          integers[8] = index;
          integers[9] = Number(mini);
          values[10] = recallAt ?? -1;
          values[11] = mix;
          values.set(colors[index], 12);
          values.set(center, 16);
          values[18] = detail;
          integers[19] = baseCount;
          values[20] = inflow;
          device.queue.writeBuffer(uniforms, 0, values);
          const encoder = device.createCommandEncoder();
          const simulation = encoder.beginComputePass();
          simulation.setPipeline(compute);
          simulation.setBindGroup(0, stream.simulation);
          const count = mini || detail > 0 ? stream.count : baseCount;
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
          pass.setPipeline(sprites);
          pass.setBindGroup(0, stream.rendering);
          pass.draw(4, count);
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
