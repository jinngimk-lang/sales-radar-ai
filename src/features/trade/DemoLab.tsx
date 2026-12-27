import { useState } from 'react'
import { Captions, Timer, RotateCcw } from 'lucide-react'

export type DemoKind = 'captions' | 'cycle'
const sample = '今晚八点，我们我们准时开播。。\nThis is  a short demo.\n请  点击屏幕右上角。'
export function DemoPoster({ kind }: { kind: DemoKind }) {
  const text = kind === 'captions'
  return (
    <div className={'demo-poster ' + kind}>
      <div className="demo-art">{text ? <Captions /> : <Timer />}</div>
      <div className="demo-panel">
        {text ? (
          <>
            <small>字幕校对　 /　 03</small>
            <b>
              我们<del>我们</del>准时开播。
            </b>
            <div className="wave">
              {Array.from({ length: 30 }, (_, i) => (
                <i key={i} style={{ height: 13 + Math.abs(Math.sin(i * 1.7)) * 68 + '%' }} />
              ))}
            </div>
          </>
        ) : (
          <>
            <small>每小时　/　理论产量</small>
            <b>300 → 400 件</b>
            <div className="demo-track">
              <i style={{ width: '75%' }} />
              <i />
            </div>
          </>
        )}
      </div>
      <div>打开试用　↗</div>
    </div>
  )
}
export function DemoLab({ kind }: { kind: DemoKind }) {
  const [source, edit] = useState(sample)
  const [before, change] = useState('12')
  const [after, revise] = useState('9')
  const [quantity, setQ] = useState('1200')
  const nums = [Number(before), Number(after), Number(quantity)]
  const valid = nums.every((n) => n > 0 && n <= 1000000 && isFinite(n)) && Number.isInteger(nums[2])
  const saved = (nums[2] * (nums[0] - nums[1])) / 60
  const cues = source
    .split('\n')
    .map((line, i) => {
      const hints = []
      if (/([一-龥]{2,4})\1|\b([A-Za-z]+) +\2\b/i.test(line)) hints.push('疑似重复词')
      if (/([。！？，、；])\1+/.test(line)) hints.push('连续标点')
      if (/ {2,}/.test(line)) hints.push('多余空格')
      if (line.length > 28) hints.push('建议分行')
      return { i, line, hints }
    })
    .filter((x) => x.hints.length)
  return (
    <div className={'demo-lab ' + kind}>
      <div className="demo-work">
        {kind === 'captions' ? (
          <>
            <h3>
              <Captions /> 字幕校对
            </h3>
            <label>
              每行一条字幕，仅在本机检查
              <textarea
                aria-label="待校对字幕"
                maxLength={2500}
                value={source}
                rows={5}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            <div role="status">
              <b>
                {!source.trim()
                  ? '输入一段字幕'
                  : cues.length
                    ? cues.length + ' 行值得复核'
                    : '未发现常见格式问题'}
              </b>
              {cues.slice(0, 6).map((c) => (
                <p key={c.i}>
                  第 {c.i + 1} 行 · {c.hints.join('、')}
                </p>
              ))}
              {cues.length > 6 && <p>另有 {cues.length - 6} 行，先处理上面的标记。</p>}
            </div>
            <button
              type="button"
              className="tr-btn"
              onClick={() =>
                edit(source.replace(/ {2,}/g, ' ').replace(/([。！？，、；])\1+/g, '$1'))
              }
            >
              整理空格和标点
            </button>
            <button type="button" className="tr-btn" onClick={() => edit(sample)}>
              <RotateCcw size={14} />
              重置示例
            </button>
          </>
        ) : (
          <>
            <h3>
              <Timer /> 单工位节拍试算
            </h3>
            <label>
              当前秒数 / 件
              <input
                aria-label="当前秒数"
                value={before}
                inputMode="decimal"
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <label>
              试点秒数 / 件
              <input
                aria-label="试点秒数"
                value={after}
                inputMode="decimal"
                onChange={(e) => revise(e.target.value)}
              />
            </label>
            <label>
              批量（件）
              <input
                aria-label="批量件数"
                value={quantity}
                inputMode="numeric"
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <div role="status">
              {valid ? (
                <>
                  <b>
                    {saved >= 0 ? '节省' : '增加'} {Number(Math.abs(saved).toFixed(2))} 分钟
                  </b>
                  <p>
                    理论小时产量从 {Math.floor(3600 / nums[0])} 到 {Math.floor(3600 / nums[1])} 件。
                  </p>
                </>
              ) : (
                '请输入正数，件数须为整数，每项不超过 100 万。'
              )}
            </div>
            <button
              type="button"
              className="tr-btn"
              onClick={() => {
                change('12')
                revise('9')
                setQ('1200')
              }}
            >
              <RotateCcw size={14} />
              重置示例
            </button>
          </>
        )}
      </div>
    </div>
  )
}
