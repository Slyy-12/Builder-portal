import { describe, expect, it } from 'vitest'
import { fitWithin } from './image'
import { MAX_INPUT_BYTES, photoPath, validatePhoto } from './photos'

describe('validatePhoto', () => {
  it('accepts JPEG, PNG and WebP', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) expect(validatePhoto({ type, size: 1000 })).toBeNull()
  })
  it('rejects other types and oversized originals', () => {
    expect(validatePhoto({ type: 'application/pdf', size: 10, name: 'a.pdf' })).toMatch(/a\.pdf/)
    expect(validatePhoto({ type: 'image/gif', size: 10 })).not.toBeNull()
    expect(validatePhoto({ type: 'text/html', size: 10 })).not.toBeNull()
    expect(validatePhoto({ type: 'image/jpeg', size: MAX_INPUT_BYTES + 1 })).not.toBeNull()
  })
})

describe('fitWithin', () => {
  it('shrinks the long edge to the limit and keeps the shape', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 })
  })
  it('never enlarges a small photo', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
})

describe('photoPath', () => {
  it('is <org>/<project>/<uuid>.jpg, a fresh name each time', () => {
    const a = photoPath('o1', 'p1')
    expect(a).toMatch(/^o1\/p1\/[0-9a-f-]{36}\.jpg$/)
    expect(photoPath('o1', 'p1')).not.toBe(a)
  })
})
