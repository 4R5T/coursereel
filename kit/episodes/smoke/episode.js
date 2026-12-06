// Engine smoke test: exercises every primitive/widget. Not part of the series.
export default {
  id: 'smoke',
  num: 99,
  title: '引擎测试',
  en: 'Engine smoke test',
  scenes: [
    {
      id: 'basics',
      title: '基础图元与公式',
      build(S) {
        const { C } = S;
        const t = S.text('一个神经元：{blue:加权求和 $wx$}，再过一个**非线性 $\\sigma$**', { x: 960, y: 200, size: 46 });
        const e1 = S.tex('\\p{y}{\\green{y}} \\p{eq}{=} \\p{s}{\\sigma}(\\p{w}{\\purple{w}} \\p{x}{\\blue{x}} + \\p{b}{b})', { x: 960, y: 420, size: 72 });
        const e2 = S.tex('\\p{y}{y} \\p{eq}{=} \\p{s}{\\sigma}\\Big(\\sum_i \\p{w}{w}_i \\p{x}{x}_i + \\p{b}{b}\\Big)', { x: 960, y: 420, size: 72 });
        const c = S.circle({ x: 400, y: 700, r: 60, fill: C.blueL, stroke: C.blue, sw: 5 });
        const a = S.arrow({ x1: 480, y1: 700, x2: 800, y2: 700, stroke: C.orange, sw: 5 });
        const r = S.rect({ x: 1000, y: 700, w: 300, h: 140, fill: C.greenL, stroke: C.green });
        S.beat('先写一行字，然后写出一个公式。', (b) => {
          b.write(t);
          b.write(e1);
        });
        S.beat('现在把公式变形成求和的形式，注意相同的符号会飞到新的位置。', (b) => {
          b.morph(e1, e2);
        });
        S.beat('再画一个圆、一个箭头和一个方块。', (b) => {
          b.create(c);
          b.create(a);
          b.create(r);
          b.indicate(e2);
        });
        S.beat('方块可以变大，圆可以换颜色，镜头还能推近。', (b) => {
          b.with(S.A.to(r, { w: 420, fill: C.orangeL }));
          b.play(S.A.to(c, { fill: C.redL, r: 80 }));
          b.camera({ cx: 700, cy: 600, zoom: 1.4 });
          b.camera({ cx: 960, cy: 540, zoom: 1 });
        });
      },
    },
    {
      id: 'widgets',
      title: '部件',
      build(S) {
        const { C } = S;
        const toks = S.tokens(['我', '爱', '吃', '苹果'], { x: 500, y: 200, childrenHidden: true });
        const bars = S.bars({ x0: 1150, y0: 520, w: 520, h: 300, labels: ['苹果', '香蕉', '米饭', '书'], values: [0.1, 0.2, 0.3, 0.4], horizontal: true });
        const m = S.matrix({ x: 500, y: 520, rows: 3, cols: 4, values: [[1, -2, 0.5, 3], [0, 1, -1, 2], [2.5, -0.5, 1, 0]] });
        const counter = S.text('0', { x: 500, y: 780, size: 64, weight: 700, color: C.purple });
        const br = S.brace({ x1: 1150, y1: 560, x2: 1670, y2: 560, label: '概率' });
        S.beat('词元一个个出现，矩阵和柱状图也出现。', (b) => {
          b.play(S.A.lag(toks.chips.map((ch) => S.A.fadeIn(ch, { shift: [0, 20] })), { lag: 0.3 }));
          b.with(S.A.write(m));
          b.play(S.A.fadeIn(bars));
          b.fadeIn(br);
        });
        S.beat('柱子的高度可以平滑变化，数字也能滚动。', (b) => {
          b.with(S.A.to(bars, { values: [0.7, 0.15, 0.1, 0.05] }, { dur: 1.5 }));
          b.add(counter);
          b.countTo(counter, 50257, { dur: 1.5, fmt: (v) => Math.round(v).toLocaleString('en-US') });
          b.circumscribe(m.cells[1][2]);
          b.to(m.cells[0][0], { v: -3 });
        });
      },
    },
    {
      id: 'plots',
      title: '函数图像与网络',
      build(S) {
        const { C } = S;
        const ax = S.axes({ x0: 160, y0: 820, w: 700, h: 560, xr: [-4, 4], yr: [-1, 4], xTicks: 2, yTicks: 1, xLabel: '$x$', yLabel: '$f(x)$', grid: true });
        const relu = ax.plot((x) => Math.max(0, x), { stroke: C.blue });
        const T = S.tracker(1);
        const sm = ax.plot((x) => Math.log(1 + Math.exp(x)), { stroke: C.orange });
        const nn = S.net({ x: 1400, y: 500, w: 600, h: 500, layers: [3, 5, 4, 2] });
        const cd = S.code('def relu(x):\n    return max(0, x)  # 负数变 0', { x: 1400, y: 860, size: 26 });
        S.beat('坐标轴上画出 ReLU，再画出它的光滑版本。', (b) => {
          b.create(ax);
          b.create(relu);
          b.create(sm);
        });
        S.beat('网络图一层一层地出现，再显示一段代码。', (b) => {
          b.create(nn, { dur: 2 });
          b.fadeIn(cd);
          b.to(T, { v: 3 }, { dur: 1 });
        });
        S.always(() => {
          sm.put({ points: ax.sample((x) => Math.log(1 + Math.exp(T.v * x)) / T.v) });
        });
      },
    },
  ],
};
