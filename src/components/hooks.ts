import { useEffect, useState, useRef, type TouchEvent, type RefObject } from 'react'
import { fallbackReadings, getReadings } from '../content/prayers'
import { report } from '../database/store'

export function useReadings() {
  const [readings, set] = useState(fallbackReadings)
  useEffect(() => {
    let alive = true
    void getReadings().then(content => { if (alive) set(content) }).catch(error => { if (alive) report(error) })
    return () => { alive = false }
  }, [])
  return readings
}

export function useSwipe(previous: () => void, next: () => void, onTouch?: () => void) {
  const point = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart(event: TouchEvent) {
      const touch = event.touches[0]
      point.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null
      onTouch?.()
    },
    onTouchEnd(event: TouchEvent) {
      const touch = event.changedTouches[0]
      const delta = point.current && { x: touch.clientX - point.current.x, y: touch.clientY - point.current.y }
      point.current = null
      if (!delta || Math.abs(delta.x) < 56 || Math.abs(delta.x) < Math.abs(delta.y) * 1.7) return
      if (delta.x > 0) next()
      else previous()
    },
  }
}

export function useAutoScroll(ref: RefObject<HTMLElement | null>, active: boolean, speed: number, stop: () => void) {
  const halt = useRef(stop)
  halt.current = stop
  useEffect(() => {
    if (!active) return
    const element = ref.current
    if (!element) return
    let frame = 0
    let previous = 0
    let accumulated = 0
    const step = (now: number) => {
      if (document.hidden || element.scrollTop + element.clientHeight >= element.scrollHeight - 2) {
        halt.current()
        return
      }
      if (previous) {
        accumulated += Math.min(now - previous, 40) * speed / 1000
        const pixels = Math.floor(accumulated)
        if (pixels) { element.scrollTop += pixels; accumulated -= pixels }
      }
      previous = now
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [ref, active, speed])
}

export function useWakeLock(enabled: boolean) {
  const [status, set] = useState<'idle' | 'active' | 'unavailable'>('idle')
  useEffect(() => {
    if (!enabled) return
    let disposed = false
    let requestId = 0
    let lock: WakeLockSentinel | undefined
    const update = async () => {
      const current = ++requestId
      if (!navigator.wakeLock) { set('unavailable'); return }
      if (document.hidden) return
      if (lock && !lock.released) return
      try {
        const result = await navigator.wakeLock.request('screen')
        if (disposed || document.hidden || requestId !== current) { await result.release(); return }
        lock = result
        set('active')
        result.addEventListener('release', () => { if (!disposed && result === lock) set('idle') }, { once: true })
      } catch { if (!disposed) set('unavailable') }
    }
    void update()
    document.addEventListener('visibilitychange', update)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', update)
      if (lock) void lock.release().catch(() => {})
    }
  }, [enabled])
  return enabled ? status : 'idle'
}
