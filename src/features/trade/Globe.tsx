import { useEffect, useRef } from 'react'

type Point = [number, number]
const rad = Math.PI / 180
const cities: Point[] = [
  [-0.1, 51.5],
  [10, 54],
  [28.9, 41],
  [55.3, 25.2],
  [72.9, 19],
  [103.8, 1.35],
  [121.5, 31.2],
  [139.6, 35.7],
  [37.6, 55.8],
  [116.4, 39.9],
  [18.4, -33.9],
  [3.4, 6.5],
  [31.2, 30.1],
  [77.1, 28.7],
  [151.2, -33.8],
  [-74, 40.7],
  [-46.6, -23.5],
  [-122.4, 37.8],
  [114.1, 22.3],
  [100.5, 13.7],
  [127, 37.5],
]
const arcs = [
  [0, 6],
  [0, 3],
  [1, 8],
  [1, 2],
  [1, 5],
  [2, 9],
  [3, 5],
  [3, 18],
  [6, 7],
  [6, 5],
  [6, 8],
  [7, 19],
  [4, 19],
  [5, 14],
  [5, 11],
  [3, 10],
  [10, 5],
  [12, 3],
  [11, 2],
  [12, 0],
  [4, 13],
  [9, 20],
  [13, 2],
  [18, 14],
  [15, 0],
  [15, 16],
  [15, 17],
  [6, 17],
  [16, 11],
  [7, 14],
  [16, 10],
]
// Scan Natural Earth 1:110m land at even surface intervals before orthographic projection.
function dots(rings: Point[][]) {
  const points: Point[] = []
  for (let y = -76; y < 85; y += 0.74) {
    const step = 0.74 / Math.cos(y * rad)
    for (const poly of rings) {
      const crossings = []
      for (let i = 1; i < poly.length; i++) {
        const [a, b] = poly[i - 1],
          [c, d] = poly[i]
        if (b > y !== d > y) crossings.push(a + ((c - a) * (y - b)) / (d - b))
      }
      crossings.sort((a, b) => a - b)
      for (let i = 1; i < crossings.length; i += 2)
        for (let x = Math.ceil(crossings[i - 1] / step) * step; x < crossings[i]; x += step)
          points.push([x, y])
    }
  }
  return points
}
function render(ctx: CanvasRenderingContext2D, land: Point[], lon: number) {
  const r = 277,
    lat = 26 * rad
  const project = ([x, y]: Point) => {
    const a = (x - lon) * rad,
      b = y * rad,
      m = Math.cos(a) * Math.cos(b)
    const u = Math.sin(a) * Math.cos(b),
      v = m * Math.sin(lat) - Math.sin(b) * Math.cos(lat)
    return [
      r * (u * 0.985 - v * 0.174),
      r * (u * 0.174 + v * 0.985),
      m * Math.cos(lat) + Math.sin(b) * Math.sin(lat),
    ]
  }
  const circle = (x: number, y: number, r: number, color: string | CanvasGradient) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  ctx.setTransform(2, 0, 0, 2, 760, 760)
  ctx.clearRect(-380, -380, 760, 760)
  const halo = ctx.createRadialGradient(0, 0, 262, 0, 0, 376)
  halo.addColorStop(0, '#368bffcc')
  halo.addColorStop(0.21, '#246aff48')
  halo.addColorStop(1, '#154eff00')
  circle(0, 0, 376, halo)
  const ocean = ctx.createRadialGradient(0, 15, 35, 0, 0, r)
  for (const [s, c] of [
    [0, '#081e52'],
    [0.73, '#0c337a'],
    [0.92, '#134aaa'],
    [0.995, '#3186f8'],
    [1, '#94dfff'],
  ] as const)
    ocean.addColorStop(s, c)
  circle(0, 0, r, ocean)
  function grid(point: (t: number) => Point, limit: number) {
    ctx.beginPath()
    let move = true
    for (let t = -limit; t <= limit; t += 2) {
      const [x, y, z] = project(point(t))
      if (z <= 0) {
        move = true
        continue
      }
      if (move) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
      move = false
    }
    ctx.strokeStyle = '#7cbcff34'
    ctx.lineWidth = 0.65
    ctx.stroke()
  }
  for (let i = -180; i < 180; i += 15) grid((t) => [i, t], 90)
  for (let j = -75; j <= 75; j += 15) grid((t) => [t, j], 180)
  for (const p of land) {
    const [x, y, z] = project(p)
    if (z < 0) continue
    ctx.globalAlpha = 0.48 + 0.24 * z + 0.16 * Math.sin(p[0] * 622 + p[1] * 345)
    circle(x, y, 0.65 + 0.51 * z, y < 0 ? '#69bdff' : '#4896fa')
  }
  ctx.globalAlpha = 1
  const pins = cities.map(project)
  for (const [a, b] of arcs) {
    const [x, y, z] = pins[a],
      [u, v, w] = pins[b]
    if (z < 0 || w < 0) continue
    const len = Math.hypot(x - u, y - v)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(
      (x + u) / 2 + (v - y) * 0.22,
      (y + v) / 2 - Math.abs(u - x) * 0.31 - len * 0.12,
      u,
      v,
    )
    ctx.strokeStyle = (a + b) % 3 === 0 ? '#a6eaffdc' : '#6dc5ff9c'
    ctx.lineWidth = (a + b) % 3 === 0 ? 1.4 : 0.95
    ctx.shadowColor = '#4acbff'
    ctx.shadowBlur = 8
    ctx.stroke()
  }
  ctx.shadowBlur = 0
  pins.forEach(([x, y, z], i) => {
    if (z <= 0) return
    const size = [0, 3, 5, 6, 11, 15].includes(i) ? 1 : 0.61
    const g = ctx.createRadialGradient(x, y, 1, x, y, 22 * size)
    g.addColorStop(0, '#52faff')
    g.addColorStop(0.32, '#27deff7a')
    g.addColorStop(1, '#299cff00')
    circle(x, y, 22 * size, g)
    circle(x, y, 8 * size, '#32d6ff60')
    ctx.strokeStyle = '#85f4ff'
    ctx.lineWidth = 0.85
    ctx.stroke()
    circle(x, y, 3.5 * size, '#fff')
  })
}
let cached: Promise<Point[]> | undefined
export function Globe() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')
    if (!ctx) return
    let active = true,
      lon = 64,
      start = 0,
      frame = 0
    cached ??= fetch('/earth.json')
      .then((r) => r.json())
      .then(dots)
    cached
      .then((data) => {
        if (!active) return
        render(ctx, data, lon)
        canvas.onpointerdown = (e) => {
          start = e.clientX
          canvas.setPointerCapture(e.pointerId)
        }
        canvas.onpointermove = (e) => {
          if (!canvas.hasPointerCapture(e.pointerId)) return
          lon -= (e.clientX - start) * 0.27
          start = e.clientX
          cancelAnimationFrame(frame)
          frame = requestAnimationFrame(() => render(ctx, data, lon))
        }
      })
      .catch(() => {
        cached = undefined
      })
    return () => {
      active = false
      cancelAnimationFrame(frame)
      canvas.onpointermove = null
      canvas.onpointerdown = null
    }
  }, [])
  return (
    <canvas
      className="earth"
      width="1520"
      height="1520"
      ref={ref}
      aria-label="可拖动的地球，连线仅为示意"
    />
  )
}
