import { beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '../../app/App'
import { resetStoreForTests } from '../../store/appStore'
import { createInitialState } from '../../domain/fixtures'

beforeEach(() => { cleanup(); localStorage.clear(); resetStoreForTests() })

describe('homepage v3', () => {
  it('shows the proposal headline and working journey actions in the hero', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: '今年聖旦，帶我去東海岸' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /選配我的旅伴/ })).toHaveAttribute('href', '#match')
    expect(screen.getByRole('link', { name: '排自己的行程' })).toHaveAttribute('href', '/itinerary')
    const tabs = within(screen.getByRole('tablist', { name: '主視覺場景' })).getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('switches hero scenes from the chapter tabs', async () => {
    const user = userEvent.setup()
    render(<App />)
    const tabs = within(screen.getByRole('tablist', { name: '主視覺場景' })).getAllByRole('tab')
    await user.click(tabs[2])
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[0]).toHaveAttribute('aria-selected', 'false')
  })

  it('prices every Table 8 case and shows a trip preview instead of the share breakdown', async () => {
    const user = userEvent.setup()
    render(<App />)
    const ticket = screen.getByRole('complementary', { name: '預約試算' })
    const rows: Array<[string, number, string]> = [['半日', 2, '2,000'], ['半日', 4, '4,000'], ['半日', 6, '6,000'], ['全日', 2, '3,600'], ['全日', 4, '7,200'], ['全日', 6, '10,800']]
    for (const [dur, n, total] of rows) {
      await user.click(screen.getByRole('button', { name: new RegExp(`^${dur}`) }))
      await user.click(screen.getByRole('button', { name: new RegExp(`^${n}\\s?人$`) }))
      expect(screen.getByTestId('quote-total'), `${dur} ${n}`).toHaveTextContent(total)
    }
    expect(ticket.textContent).not.toMatch(/青年旅伴|在地業者|平台營運|供給池|vY/)
    expect(within(ticket).getByLabelText('這趟行程預覽').querySelectorAll('li').length).toBeGreaterThan(2)
  })

  it('ignores pricing edited in the demo settings and keeps Table 8 prices', () => {
    const edited = createInitialState()
    edited.revenueAssumptions = { ...edited.revenueAssumptions, halfDayPrice: 951 }
    localStorage.setItem('valley-freedom-state-v1', JSON.stringify(edited))
    resetStoreForTests()
    render(<App />)
    expect(screen.getByTestId('quote-total')).toHaveTextContent('2,000')
    expect(screen.getByRole('button', { name: /半日 4h/ })).toHaveTextContent('NT$1,000')
  })

  it('sends the chosen plan to companion search', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(screen.getByTestId('quote-total')).toHaveTextContent('2,000')
    await user.click(screen.getByRole('button', { name: /全日 8h/ }))
    await user.click(screen.getByRole('button', { name: /^4\s?人$/ }))
    expect(screen.getByTestId('quote-total')).toHaveTextContent('7,200')
    await user.click(screen.getByRole('button', { name: /純陪同/ }))
    const href = screen.getByRole('link', { name: /依條件找旅伴/ }).getAttribute('href') ?? ''
    const params = new URLSearchParams(href.split('?')[1])
    expect(href.startsWith('/companions?')).toBe(true)
    expect(params.get('duration')).toBe('full-day')
    expect(params.get('partySize')).toBe('4')
    expect(params.get('service')).toBe('companionship')
  })

  it('lists experiences without prices and links each to its detail page', () => {
    render(<App />)
    const list = document.querySelector('.vh-exp-list') as HTMLElement
    expect(within(list).getByRole('link', { name: /文旦田裡的一日農事/ })).toHaveAttribute('href', '/experiences/experience-1')
    expect(list.textContent).not.toMatch(/NT\$/)
    expect(screen.getByRole('link', { name: /瀏覽全部體驗/ })).toHaveAttribute('href', '/experiences')
  })

  it('offers each of the four regions', () => {
    render(<App />)
    for (const id of ['taroko', 'coast-11', 'valley-9', 'south-link']) {
      expect(document.querySelector(`.vh-route[href="/explore/${id}"]`)).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: /看路線地圖/ })).toHaveAttribute('href', '/explore/map')
  })

  it('has three role entrances (no admin) that lead to real workspaces', () => {
    render(<App />)
    const portals = [...document.querySelectorAll<HTMLAnchorElement>('.vh-portal')]
    expect(portals.map((p) => p.getAttribute('href'))).toEqual(['/explore', '/companion', '/operator'])
    expect(document.querySelector('.vh-portals')?.textContent).not.toMatch(/平台管理|管理員|管理後台/)
    expect(document.querySelectorAll('.vh-portal img[src*="cutout"]')).toHaveLength(0)
  })

  it('animates the key statistics section with labelled data', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: '旅人來了，卻停太短' })).toBeInTheDocument()
    expect(document.querySelectorAll('.vh-card')).toHaveLength(4)
    expect(screen.getByText('自行規劃行程')).toBeInTheDocument()
  })

  it('keeps the homepage free of emoji and terminal punctuation in headings', () => {
    render(<App />)
    const home = document.querySelector('.vf-home') as HTMLElement
    expect(home.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
    const headings = [...home.querySelectorAll('h1, h2, h3')]
    expect(headings.length).toBeGreaterThan(0)
    for (const heading of headings) expect(heading.textContent?.trim()).not.toMatch(/[，。？！、：；,.!?;:]$/)
  })
})
