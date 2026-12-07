import { useEffect } from 'react'
import './App.css'
import IpLookup from './components/IpLookup'

function App() {
  useEffect(() => {
    if (window.location.hash !== '#ip') {
      window.history.replaceState(null, '', '#ip')
    }
  }, [])

  useEffect(() => {
    const background = document.getElementById('background')
    const canTilt = window.matchMedia('(hover: hover) and (pointer: fine)')
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    if (!background || !canTilt.matches || reduceMotion.matches) return

    let frameId: number | null = null
    let tiltX = 0
    let tiltY = 0

    const applyTilt = () => {
      background.style.setProperty('--background-tilt-x', `${tiltX}deg`)
      background.style.setProperty('--background-tilt-y', `${tiltY}deg`)
      frameId = null
    }

    const scheduleTilt = () => {
      if (frameId === null) frameId = window.requestAnimationFrame(applyTilt)
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return

      const horizontalPosition = (event.clientX / window.innerWidth) * 2 - 1
      const verticalPosition = (event.clientY / window.innerHeight) * 2 - 1
      tiltY = horizontalPosition * 5
      tiltX = verticalPosition * -5
      scheduleTilt()
    }

    const resetTilt = () => {
      tiltX = 0
      tiltY = 0
      scheduleTilt()
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerleave', resetTilt)
    window.addEventListener('blur', resetTilt)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerleave', resetTilt)
      window.removeEventListener('blur', resetTilt)
      if (frameId !== null) window.cancelAnimationFrame(frameId)
      background.style.removeProperty('--background-tilt-x')
      background.style.removeProperty('--background-tilt-y')
    }
  }, [])

  return (
    <>
      <div id="background" className="background-element" aria-hidden="true" />
      <main id="foreground" className="app-content">
        <IpLookup />
      </main>
      <footer className="footer-element">
        <p className="font-xanh-mono italic" style={{ fontSize: '1.3rem' }}>IP Intelligence</p>
        <p className="font-xanh-mono">made by Vlad in 2026.</p>
        <p className="font-xanh-mono"><a href="https://stnsc.net" target="_blank" rel="noopener noreferrer">stnsc.net</a></p>
      </footer>
    </>
  )
}

export default App
