import { useEffect, useRef } from 'react'
import {
  AmbientLight, BoxGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide,
  GridHelper, Group, Line, LineBasicMaterial, Mesh, MeshStandardMaterial, PerspectiveCamera,
  Scene as ThreeScene, SphereGeometry, TorusGeometry, Vector3, WebGLRenderer, BufferGeometry,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Icon } from '../components/Icon'

const landmark3d: Record<string, [number, number, number]> = {
  black: [31, 6, 31], door: [32, 12, 13], maqam: [57, 5, 3], hijr: [0, 5, -54], yemeni: [-31, 4, 31],
}
type Command = 'reset' | 'closer' | 'farther' | 'rotate'

export default function Scene({ moving, point, angle, onFailure }: {
  moving: boolean; point: string; angle: number; onFailure: (value: boolean) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const command = useRef<((value: Command) => void) | null>(null)
  const invalid = useRef(onFailure)
  const changes = useRef({ moving, point, angle })
  invalid.current = onFailure
  changes.current = { moving, point, angle }
  const draw = useRef<(() => void) | null>(null)

  useEffect(() => {
    const host = container.current
    if (!host) return
    let renderer: WebGLRenderer
    try { renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true }) }
    catch { invalid.current(true); return }
    const canvas = renderer.domElement
    const scene = new ThreeScene()
    scene.background = new Color('#e7ebdf')
    const camera = new PerspectiveCamera(39, 1, 1, 480)
    camera.position.set(132, 157, 160)
    const controls = new OrbitControls(camera, canvas)
    controls.target.set(0, 10, 0)
    controls.enablePan = false
    controls.rotateSpeed = .65
    controls.maxPolarAngle = Math.PI * .46
    controls.minDistance = 102
    controls.maxDistance = 330
    controls.update()
    controls.saveState()
    renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio))
    const geometry: { dispose: () => void }[] = []
    const surfaces: { dispose: () => void }[] = []
    const entities = new Group()
    scene.add(entities)
    function model(shape: BufferGeometry, color: string, x: number, y: number, z: number) {
      const material = new MeshStandardMaterial({ color, roughness: .82, side: DoubleSide })
      const mesh = new Mesh(shape, material)
      geometry.push(shape)
      surfaces.push(material)
      mesh.position.set(x, y, z)
      entities.add(mesh)
      return mesh
    }
    function box(w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
      return model(new BoxGeometry(w, h, d), color, x, y, z)
    }
    const floor = model(new CircleGeometry(110, 58), '#c9ccb7', 0, -.06, 0)
    floor.rotation.x = -Math.PI / 2
    box(66, 2, 66, '#8d8270', 0, 1, 0)
    box(60, 46, 60, '#252b27', 0, 25, 0)
    box(60.7, 4.4, 60.7, '#c2a36b', 0, 36, 0)
    box(1.1, 19, 9, '#d2a857', 30.5, 13, 13)
    model(new SphereGeometry(3.4, 14, 12), '#131514', 30, 7, 30)
    model(new CylinderGeometry(5, 7, 7, 9), '#af8950', 57, 3.5, 3)
    const hijr = model(new TorusGeometry(22, 2, 8, 40, Math.PI), '#d3c09b', 0, 2, -31)
    hijr.rotation.x = -Math.PI / 2

    const track = new BufferGeometry().setFromPoints(Array.from({ length: 97 }, (_, index) => {
      const theta = index * Math.PI / 48
      return new Vector3(76 * Math.cos(theta), .18, 74 * Math.sin(theta))
    }))
    const trackMaterial = new LineBasicMaterial({ color: '#3a7961' })
    geometry.push(track); surfaces.push(trackMaterial)
    scene.add(new Line(track, trackMaterial))
    const grid = new GridHelper(185, 18, 0x96a894, 0xb5bfae)
    geometry.push(grid.geometry); surfaces.push(grid.material)
    grid.position.y = -.18
    scene.add(grid)
    const person = new Group()
    const marker = model(new CircleGeometry(5.2, 20), '#d9a24a', 0, .3, 0)
    marker.rotation.x = -Math.PI / 2
    person.add(marker)
    const body = model(new CylinderGeometry(1.4, 3.1, 6, 12), '#316d59', 0, 0, 0)
    body.position.y = 3
    person.add(body)
    const head = model(new SphereGeometry(1.65, 12, 10), '#d0a68a', 0, 0, 0)
    head.position.y = 7.25
    person.add(head)
    scene.add(person)
    const highlighter = model(new SphereGeometry(3.1, 12, 10), '#ebbf5e', 0, 0, 0)
    const sunlight = new DirectionalLight('#fff4de', 2.4)
    sunlight.position.set(68, 105, 46)
    scene.add(sunlight, new AmbientLight('#eef3e9', 1.15))

    let visible = true
    let frame = 0
    let stopAngle = changes.current.angle
    let phase = stopAngle
    let previous = 0
    let lost = false
    function render() {
      if (lost || !visible || document.hidden) return
      if (stopAngle !== changes.current.angle) {
        stopAngle = changes.current.angle
        phase = stopAngle
      }
      const coord = landmark3d[changes.current.point] ?? landmark3d.black
      highlighter.position.set(coord[0], coord[1] + 4, coord[2])
      person.position.set(76 * Math.cos(phase), 0, 74 * Math.sin(phase))
      renderer.render(scene, camera)
    }
    function tick(now: number) {
      frame = 0
      if (!visible || document.hidden || lost || !changes.current.moving) { previous = 0; return }
      if (previous) phase -= Math.min(45, now - previous) * .00051
      previous = now
      render()
      frame = requestAnimationFrame(tick)
    }
    function schedule() {
      render()
      if (changes.current.moving && !frame && !lost && !document.hidden && visible) frame = requestAnimationFrame(tick)
    }
    draw.current = schedule
    command.current = value => {
      if (value === 'reset') { phase = stopAngle; controls.reset() }
      else {
        const position = camera.position.clone().sub(controls.target)
        if (value === 'rotate') position.applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 5)
        else position.setLength(Math.max(102, Math.min(330, position.length() * (value === 'closer' ? .82 : 1.22))))
        camera.position.copy(controls.target).add(position)
        controls.update()
      }
      render()
    }
    function resize() {
      const { clientWidth, clientHeight } = host!
      if (!clientWidth || !clientHeight) return
      camera.aspect = clientWidth / clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(clientWidth, clientHeight, false)
      schedule()
    }
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) schedule()
      else { cancelAnimationFrame(frame); frame = 0; previous = 0 }
    })
    const observer = new ResizeObserver(resize)
    const onHidden = () => {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; previous = 0 }
      else schedule()
    }
    const onLost = (event: Event) => { event.preventDefault(); lost = true; invalid.current(true) }
    canvas.setAttribute('aria-hidden', 'true')
    canvas.addEventListener('webglcontextlost', onLost)
    host.append(canvas)
    observer.observe(host)
    intersection.observe(host)
    controls.addEventListener('change', render)
    document.addEventListener('visibilitychange', onHidden)
    try { resize() } catch { invalid.current(true) }
    return () => {
      cancelAnimationFrame(frame)
      intersection.disconnect()
      observer.disconnect()
      document.removeEventListener('visibilitychange', onHidden)
      canvas.removeEventListener('webglcontextlost', onLost)
      controls.dispose()
      geometry.forEach(item => item.dispose())
      surfaces.forEach(item => item.dispose())
      renderer.dispose()
      canvas.remove()
      command.current = null
      draw.current = null
    }
  }, [])
  useEffect(() => { draw.current?.() }, [moving, point, angle])
  return <>
    <div className="scene-container" ref={container}/>
    <p className="subtle">اسحبي بإصبع للدوران، وبإصبعين قرّبي أو بعّدي.</p>
    <div className="row wrap">
      <button className="btn secondary compact" onClick={() => command.current?.('rotate')}><Icon name="rotate"/> تدوير</button>
      <button className="btn secondary compact" onClick={() => command.current?.('closer')}>تقريب</button>
      <button className="btn secondary compact" onClick={() => command.current?.('farther')}>إبعاد</button>
      <button className="btn secondary compact" onClick={() => command.current?.('reset')}>إعادة العرض</button>
    </div>
  </>
}
