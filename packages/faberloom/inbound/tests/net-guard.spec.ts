/**
 * The pinned lookup keeps both answer forms Node asks for. Node 20 and later
 * pass `all: true` while connecting and expect an array of addresses; answering
 * the single-address form leaves the socket without an address, so the whole
 * remote fetch (mail images, link previews) fails before reaching the server.
 */
import { describe, expect, it, vi } from 'vitest'
import { pinnedLookup } from '../src/net-guard.ts'

const ADDRESS = { address: '93.184.216.34', family: 4 } as const

describe('pinnedLookup', () => {
  it('answers every address when Node asks for all of them', () => {
    const callback = vi.fn()

    pinnedLookup(ADDRESS)('img.example', { all: true }, callback)

    expect(callback).toHaveBeenCalledWith(null, [{ address: '93.184.216.34', family: 4 }])
  })

  it('answers one address when Node asks for one', () => {
    const callback = vi.fn()

    pinnedLookup(ADDRESS)('img.example', {}, callback)

    expect(callback).toHaveBeenCalledWith(null, '93.184.216.34', 4)
  })
})
