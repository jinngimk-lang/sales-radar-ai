import { execFileSync, spawn } from 'node:child_process'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const BASE_URL = 'http://127.0.0.1:4173'
const TARGET_NAME = 'E2E 欧洲工业机器人买家'
const TARGET_PRODUCT = 'industrial robot procurement'

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  return execFileSync(
    'bash',
    [
      '-lc',
      'command -v google-chrome || command -v google-chrome-stable || command -v chromium || command -v chromium-browser',
    ],
    { encoding: 'utf8' },
  ).trim()
}

async function waitForServer(url, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs
  let lastError = null
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return
      lastError = new Error(`preview returned HTTP ${response.status}`)
    } catch (error) {
      lastError = error
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw lastError ?? new Error('preview did not become ready')
}

async function waitForBodyIncludes(page, expectedText) {
  await page.waitForFunction(
    (text) => document.body.innerText.includes(text),
    { timeout: 8_000 },
    expectedText,
  )
}

function stopPreview(preview) {
  if (!preview.pid) return
  try {
    if (process.platform === 'win32') {
      preview.kill('SIGTERM')
    } else {
      process.kill(-preview.pid, 'SIGTERM')
    }
  } catch {
    // The preview may already have exited; cleanup remains best-effort.
  }
}

async function main() {
  const preview = spawn(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      'preview',
      '--config',
      'vite.config.ts',
      '--host',
      '127.0.0.1',
      '--port',
      '4173',
      '--strictPort',
    ],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_ENV: 'production' },
      detached: process.platform !== 'win32',
    },
  )

  let previewOutput = ''
  preview.stdout.on('data', (chunk) => {
    previewOutput += chunk.toString()
  })
  preview.stderr.on('data', (chunk) => {
    previewOutput += chunk.toString()
  })

  let browser
  try {
    await waitForServer(`${BASE_URL}/app/targets`)

    browser = await puppeteer.launch({
      executablePath: findChrome(),
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    })
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })

    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    async function click(text, selector = 'button') {
      await page.waitForFunction(
        (t, s) =>
          [...document.querySelectorAll(s)].some((e) => e.offsetHeight && e.innerText.trim() === t),
        { timeout: 7000 },
        text,
        selector,
      )
      for (const btn of await page.$$(selector))
        if (await btn.evaluate((el, t) => el.offsetHeight && el.innerText.trim() === t, text)) {
          await btn.click()
          return
        }
      throw Error('missing button ' + text)
    }
    async function checkPalette(selector) {
      const issues = await page.$$eval(selector, (elements) =>
        elements.flatMap((el) => {
          if (!el.offsetWidth || !el.offsetHeight) return []
          const style = getComputedStyle(el)
          const bad = ['backgroundColor', 'color'].some((key) => {
            const channels = style[key].match(/\d+/g).slice(0, 3).map(Number)
            return Math.max(...channels) - Math.min(...channels) > 10
          })
          return bad ? [el.tagName + '.' + el.className] : []
        }),
      )
      if (issues.length) throw Error('non-neutral controls: ' + issues)
    }
    for (const [slug, caption, stage] of [
      ['orbit', '充电', '虚拟主播'],
      ['cafe', '第二杯咖啡', '等第二杯'],
      ['workshop', '盾牌', null],
      ['cafe&scene=6', '第二杯咖啡', '猫店长'],
    ]) {
      await page.goto(BASE_URL + '/app/home?card=' + slug, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.story-sheet[open] .card-tools')
      const title = await page.$eval('.story-info h2', (e) => e.textContent)
      await checkPalette('.story-info button, .story-info .profile i, .story-info a')
      if (!title.includes(caption)) throw Error('wrong shared card ' + slug)
      if (
        stage &&
        (await page.$eval('.scene-picks [aria-pressed=true]', (e) => e.textContent)) !== stage
      )
        throw Error('wrong template ' + slug)
      await page.keyboard.press('Escape')
      await page.waitForSelector('.story-sheet', { hidden: true })
    }
    await page.goto(BASE_URL + '/app/home', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.story-card')
    await page.waitForFunction(() => document.querySelector('img.wordmark')?.naturalWidth)
    if (
      !(await page.evaluate(() =>
        ['.sky', '.tr-nav'].every(
          (s) =>
            getComputedStyle(document.querySelector(s)).backgroundColor === 'rgb(255, 255, 255)',
        ),
      ))
    )
      throw Error('expected white navigation')
    await checkPalette('.tr-nav button, .board-head button, .board-head h1')
    if (await page.$('aside nav')) throw Error('legacy nav')
    if (await page.$('nav button:has(.lucide-sliders-horizontal)')) throw Error('duplicate search')
    await click('找全球线索', '.examples button')
    await click('细化搜索', '.examples button')
    if (
      await page.evaluate(() =>
        document.querySelector('.trade-modal')?.innerText.includes('网页查询'),
      )
    )
      throw Error('empty search shows a made-up query')
    await page.keyboard.press('Escape')
    await page.type('.finder input', '工业机器人')
    await click('细化搜索', '.examples button')
    await waitForBodyIncludes(page, '机器人夹爪')
    const productField = '.trade-modal input[placeholder="输入产品名称或规格"]'
    await page.click(productField, { clickCount: 3 })
    await page.type(productField, '咖啡生豆')
    await waitForBodyIncludes(page, '咖啡包装袋')
    if (
      await page.evaluate(() =>
        document.querySelector('.trade-modal')?.innerText.includes('机器人夹爪'),
      )
    )
      throw Error('old product suggestions after editing refined search')
    await page.keyboard.press('Escape')
    await page.waitForSelector('.trade-modal', { hidden: true })
    await page.click('.poster:has(.scene-4)')
    await page.waitForSelector('.slide-picks')
    for (const stage of [
      '虚拟主播',
      '等第二杯',
      '屋顶首映',
      '机器人工坊',
      '猫店长',
      '海上列车',
      '沙海巨兽',
      '企鹅车队',
      '环地轨道',
      '霓虹雨夜',
      '雪山列车',
      '雨林遗迹',
    ])
      await click(stage, '.scene-picks button')
    for (const side of ['正面', '侧面', '背面', '封面']) await click(side, '.slide-picks button')
    await click('用此模板发布')
    await page.waitForSelector('input[aria-label="添加商品图片"][multiple]')
    await checkPalette('.composer button, .composer input, .coach')
    await page.keyboard.press('Escape')
    await page.select('[aria-label="行业筛选"]', '精品咖啡')
    await click('精品烘焙商如何采购生豆？从一份透明度报告看起', '.story-title')
    await waitForBodyIncludes(page, '首次联系草稿')
    await page.click('.story-info .contact-draft summary')
    await click('生成中文')
    await click('生成英文')
    await page.click('.story-info .save')
    await click('让 Agent 分析')
    await page.waitForSelector('.wb-reference')
    if ((await page.$$eval('.wb-reference', (xs) => xs.length)) !== 1)
      throw Error('lost selected evidence')
    for (const q of ['排跟进顺序', '拓展用途', '写英文草稿']) await click(q)
    await page.click('.wb-reference')
    await page.waitForSelector('.trade-modal')
    await page.keyboard.press('Escape')
    await page.waitForSelector('.wb[open]')
    await page.keyboard.press('Escape')
    await click('工业机器人', '.examples button')
    await page.waitForSelector('.result .details')
    await page.mouse.move(0, 0)
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a instanceof CSSTransition)
          .map((a) => a.finished.catch(() => {})),
      ),
    )
    await checkPalette(
      '.launch, .publish-button, .tr-guide button, .result-title button, .number, .filter-tabs button, .details',
    )
    const consistent = await page.evaluate(() => {
      const bg = (selector) => getComputedStyle(document.querySelector(selector)).backgroundColor
      return (
        bg('.tr-guide [aria-pressed=true]') === bg('.filter-tabs [aria-pressed=true]') &&
        bg('.number') === bg('.details') &&
        bg('.details') === bg('.ask-agent') &&
        bg('.launch') === bg('.publish-button') &&
        getComputedStyle(document.querySelector('.finder')).boxShadow === 'none'
      )
    })
    if (!consistent) throw Error('inconsistent search and filter controls')
    await page.click('.details')
    await waitForBodyIncludes(page, '首次联系草稿')
    await page.keyboard.press('Escape')
    await page.click('.roles button:nth-child(2)')
    await waitForBodyIncludes(page, 'KUKA')
    await page.setViewport({ width: 390, height: 844 })
    await page.click('.roles button:nth-child(3)')
    await click('供需配对')
    await page.waitForSelector('.match-side select')
    const names = await page.$$eval('.match-side select', (fields) =>
      fields.map((el) => el.selectedOptions[0].innerText.split(' · ')[0]),
    )
    if (names.length !== 2 || names[0] === names[1]) throw Error('duplicate match participants')
    if ((await page.$eval('.trade-modal textarea', (e) => e.value)).includes(names[1]))
      throw Error('broker draft privacy')
    await page.keyboard.press('Escape')
    await page.click('.result-title .tr-btn:has(.lucide-users-round)')
    await page.waitForSelector('.channel-row a[href^="https://"]')
    await page.click('.channel-row .text-link')
    await waitForBodyIncludes(page, '首次联系草稿')
    await page.keyboard.press('Escape')
    await click('返回广场')
    await click('组队与许愿')
    await click('许个愿')
    await page.waitForSelector('.composer .split-form')
    await page.type('.composer input[name=product]', '测试愿望')
    if (!(await page.$eval('.composer .project-cover', (el) => el.innerText.includes('测试愿望'))))
      throw Error('missing project cover')
    page.once('dialog', (dialog) => void dialog.accept())
    await page.keyboard.press('Escape')
    await page.waitForSelector('.composer', { hidden: true })
    await click('推荐', '.channels button')
    for (const [width, height] of [
      [1440, 900],
      [900, 680],
      [768, 1024],
      [844, 390],
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewport({ width, height })
      for (const tab of ['我的收藏', '洽谈室', '全球发现']) {
        await click(tab, 'nav>button')
        const summary = '.tr-nav details summary'
        for (let i = 1; i <= 3; i++) {
          await page.click(summary)
          await page.waitForSelector('.tr-nav details[open]')
          const ok = await page.$$eval(
            '.tr-nav details div button',
            (els) =>
              els.length === 3 &&
              els.every((el) => {
                const { left: l, top: t, width: w, height: h } = el.getBoundingClientRect()
                return (
                  el.contains(document.elementFromPoint(l + w / 2, t + h / 2)) &&
                  l >= 0 &&
                  t >= 0 &&
                  l + w <= innerWidth &&
                  t + h <= innerHeight
                )
              }),
          )
          if (!ok) throw Error('clipped ' + width + ' ' + tab + ' ' + i)
          await page.click('.tr-nav details div button:nth-child(' + i + ')')
          await page.waitForSelector('dialog[open]', { timeout: 2500 })
          await checkPalette(
            'dialog[open] .wb-content button, dialog[open] .wb-tabs button, .trade-modal button',
          )
          const bounds = await page.$eval('dialog[open]', (el) => {
            let r = el.getBoundingClientRect()
            return [
              r.left,
              r.top,
              innerWidth - r.right,
              innerHeight - r.bottom,
              el.scrollWidth - el.clientWidth,
            ]
          })
          if (bounds.slice(0, 4).some((x) => x < -1) || bounds[4] > 1)
            throw Error('overflow ' + width + ' ' + bounds)
          if (i % 2 === 0) await page.keyboard.press('Escape')
          else await page.click('[aria-label="关闭工作区"]')
          await page.waitForSelector('dialog[open]', { hidden: true, timeout: 2500 })
          if (
            await page.evaluate(
              () => document.body.scrollWidth > innerWidth + 1 || location.pathname !== '/app/home',
            )
          )
            throw Error('overflow or route change ' + width)
        }
        if (tab === '洽谈室')
          for (const label of ['沟通记录', '已核实意向', '全部洽谈'])
            await click(label, '.room-tabs button')
      }
    }
    await page.setViewport({ width: 1440, height: 900 })
    for (const name of ['历史搜索', '帮助', '工作区设置']) {
      await page.click('button[aria-label="' + name + '"]')
      await page.waitForSelector('dialog[open]')
      if (name === '工作区设置') await click('重新检查连接')
      await page.keyboard.press('Escape')
    }
    await page.goto(BASE_URL + '/app/home?view=rooms&lang=en', { waitUntil: 'domcontentloaded' })
    await waitForBodyIncludes(page, 'New discussion')
    await page.click('.tr-rooms .tr-btn.blue')
    await waitForBodyIncludes(page, 'Display name')
    await page.click('.room-language')
    await waitForBodyIncludes(page, '对外称呼')
    await page.goto(BASE_URL + '/app/targets')
    await page.waitForSelector('input[placeholder="例如：欧洲工业机器人买家"]')
    await page.type('input[placeholder="例如：欧洲工业机器人买家"]', TARGET_NAME)
    await page.type('input[placeholder="输入你要围绕什么做研究"]', TARGET_PRODUCT)
    await page.select('.wb-content>.wb-fields label:last-child select', '欧洲')
    await page.click('.wb-options summary')
    await page.select('.wb-options label:last-child select', 'INVESTMENT')
    await page.select('.wb-options label:nth-child(2) select', 'Company')
    await click('保存目标')
    await waitForBodyIncludes(page, TARGET_NAME)
    await click('保存目标')
    await waitForBodyIncludes(page, '已有相同条件')
    await page.reload()
    await page.waitForSelector('nav summary')
    await page.click('nav summary')
    await click('商业目标', 'nav button')
    await waitForBodyIncludes(page, TARGET_NAME)
    await click('暂停')
    await click('恢复')
    await click('去市场雷达')
    await waitForBodyIncludes(page, '扫描市场')
    const data = await page.$$eval('.wb-fields input,.wb-fields select', (els) =>
      els.map((e) => e.value),
    )
    if (![TARGET_PRODUCT, '欧洲', 'INVESTMENT', 'Company'].every((t) => data.includes(t)))
      throw Error('context lost ' + data)
    const text = await page.evaluate(() => document.body.innerText)
    if (/Browserbase|REVENUE_OPERATOR_TOKEN|启动 Live|等待云端浏览器开始研究|准备好赚钱/.test(text))
      throw Error('legacy UI')
    for (const [path, label] of Object.entries({
      command: '询问 Agent',
      revenue: '扫描市场',
      market: '扫描市场',
      discover: '产品关键词',
      account: '默认匹配地区',
      communication: '沟通记录',
      intent: '已核实意向',
    })) {
      await page.goto(BASE_URL + '/app/' + path)
      await waitForBodyIncludes(page, label)
      if (new URL(page.url()).pathname !== '/app/home') throw Error('legacy route ' + path)
    }
    if (pageErrors.length > 0) {
      throw new Error(`uncaught browser errors: ${pageErrors.join(' | ')}`)
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          checks: [
            'shared cards, twelve scenes and three views, upload entry, company detail & draft language',
            'focused Agent and return from reference',
            'neutral controls in search, cards, composer, dialogs and workbench',
            '54 menu windows over three main views at six sizes',
            'in-place legacy entry points, keyboard dismissals, English invitation',
            'target deduplication, pause, restore, carry-over and persistence',
          ],
        },
        null,
        2,
      ),
    )
    console.log('[browser-smoke] checks-complete')
  } catch (error) {
    console.error(previewOutput)
    throw error
  } finally {
    if (browser) await browser.close()
    stopPreview(preview)
  }
}

await main()
