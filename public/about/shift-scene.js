import {
  AmbientLight, BoxGeometry, CylinderGeometry, DirectionalLight, Group, Mesh,
  MeshStandardMaterial, OrthographicCamera, Scene, SphereGeometry, WebGLRenderer,
} from '../market/three.module.min.js'

const wine = '#8f3857'
const blush = '#eeb3c5'
const cream = '#fff2df'
const stations = [-3.4, 0, 3.4]

class ShiftScene extends HTMLElement {
  static observedAttributes = ['data-step']

  connectedCallback() {
    let renderer
    try {
      renderer = new WebGLRenderer({ alpha: true, antialias: true })
    } catch {
      return
    }

    const scene = new Scene()
    const camera = new OrthographicCamera()
    camera.position.set(6, 8, 13)
    camera.lookAt(0, 0.65, 0)
    const light = new DirectionalLight('#fff0e0', 2.5)
    light.position.set(-3, 6, 5)
    scene.add(new AmbientLight('#fff1fa', 1.8), light)

    const box = (parent, color, width, height, depth, x, y, z) => {
      const mesh = new Mesh(new BoxGeometry(width, height, depth), new MeshStandardMaterial({ color }))
      mesh.position.set(x, y, z)
      parent.add(mesh)
      return mesh
    }
    const platforms = stations.map((x, index) => {
      const group = new Group()
      group.position.x = x
      scene.add(group)
      return box(group, wine, 2.7, 0.32, 2.1, 0, 0.16, 0)
    })

    // Checkout terminal and receipt.
    const checkout = platforms[0].parent
    box(checkout, cream, 1.4, 0.34, 1, 0, 0.49, 0)
    box(checkout, '#432538', 1.25, 0.73, 0.14, 0, 1.05, -0.26)
    box(checkout, blush, 1.03, 0.52, 0.03, 0, 1.05, -0.17)
    box(checkout, '#ffffff', 0.5, 0.025, 0.78, 0.36, 0.68, 0.3)

    // Inventory cartons with tape seams.
    const inventory = platforms[1].parent
    for (const [x, y, color] of [[-0.52, 0.67, cream], [0.52, 0.67, blush], [-0.52, 1.37, '#d685a1']]) {
      box(inventory, color, 0.94, 0.69, 1, x, y, 0)
      box(inventory, '#a05b65', 0.13, 0.015, 1.01, x, y + 0.35, 0)
    }

    // Closing report with three bars.
    const closing = platforms[2].parent
    box(closing, '#4b263b', 1.9, 1.55, 0.14, 0, 1.15, -0.26)
    for (const [x, h, color] of [[-0.53, 0.38, blush], [0, 0.58, '#d685a1'], [0.53, 0.86, cream]]) {
      box(closing, color, 0.28, h, 0.06, x, 0.58 + h / 2, -0.15)
    }

    box(scene, '#a0627d', 7.1, 0.04, 0.06, 0, 0.04, 1.75)
    for (const x of stations) {
      const marker = new Mesh(new CylinderGeometry(0.14, 0.14, 0.05, 24), new MeshStandardMaterial({ color: blush }))
      marker.position.set(x, 0.075, 1.75)
      scene.add(marker)
    }

    const signal = new Mesh(new SphereGeometry(0.18, 24, 16), new MeshStandardMaterial({
      color: '#ffe6b9', emissive: '#c98248', emissiveIntensity: 0.8,
    }))
    signal.position.set(stations[0], 0.22, 1.75)
    scene.add(signal)

    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const render = () => renderer.render(scene, camera)
    const resize = () => {
      const { width, height } = this.getBoundingClientRect()
      if (!width || !height) return
      const aspect = width / height
      const vertical = Math.max(2.65, 5.35 / aspect)
      Object.assign(camera, { left: -vertical * aspect, right: vertical * aspect, top: vertical, bottom: -vertical })
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
      renderer.setSize(width, height, false)
      render()
      this.classList.add('ready')
    }

    this.updateStep = () => {
      cancelAnimationFrame(frame)
      const index = Number(this.dataset.step)
      const target = stations[index] ?? stations[0]
      const from = signal.position.x
      const start = performance.now()
      platforms.forEach((platform, i) => platform.material.color.set(i === index ? '#cb6f90' : wine))

      const animate = (now) => {
        const progress = motion.matches ? 1 : Math.min((now - start) / 560, 1)
        const eased = 1 - (1 - progress) ** 3
        signal.position.x = from + (target - from) * eased
        signal.position.y = 0.22 + Math.sin(progress * Math.PI) * 0.46
        render()
        if (progress < 1) frame = requestAnimationFrame(animate)
      }
      if (motion.matches || from === target) animate(start + 560)
      else frame = requestAnimationFrame(animate)
    }

    this.append(renderer.domElement)
    const observer = new ResizeObserver(resize)
    observer.observe(this)
    this.updateStep()
    this.cleanup = () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      scene.traverse(node => {
        node.geometry?.dispose()
        node.material?.dispose()
      })
      renderer.dispose()
      renderer.domElement.remove()
      this.classList.remove('ready')
      this.updateStep = undefined
    }
  }

  attributeChangedCallback() {
    this.updateStep?.()
  }

  disconnectedCallback() {
    this.cleanup?.()
    this.cleanup = undefined
  }
}

if (!customElements.get('soqive-shift-scene')) customElements.define('soqive-shift-scene', ShiftScene)
