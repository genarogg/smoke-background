"use client"

import type React from "react"
import { useRef, useMemo } from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import {
  TextureLoader, AdditiveBlending, Matrix4, Vector3,
  InstancedMesh, InstancedBufferAttribute, ShaderMaterial
} from "three"
import { useLoader } from "@react-three/fiber"
import "../styles/smoke-background.css"

interface SmokeParticle {
  position: Vector3
  rotation: number
  rotationSpeed: number
  scale: number
  opacity: number
  velocity: Vector3
  life: number
  maxLife: number
}

const smokeVertexShader = `
  attribute float instanceOpacity;
  varying float vOpacity;
  varying vec2 vUv;
  
  void main() {
    vOpacity = instanceOpacity;
    vUv = uv;
    vec4 mvPosition = vec4(position, 1.0);
    mvPosition = instanceMatrix * mvPosition;
    mvPosition = modelViewMatrix * mvPosition;
    gl_Position = projectionMatrix * mvPosition;
  }
`

const smokeFragmentShader = `
  uniform sampler2D map;
  varying float vOpacity;
  varying vec2 vUv;
  
  void main() {
    vec4 texColor = texture2D(map, vUv);
    gl_FragColor = vec4(texColor.rgb, texColor.a * vOpacity);
  }
`

// Curva ease-in-out cúbica: transición suave en ambos extremos
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function createParticle(visibleWidth: number, visibleHeight: number): SmokeParticle {
  return {
    position: new Vector3(
      (Math.random() - 0.5) * visibleWidth * 1.2,
      -visibleHeight * 0.6 - Math.random() * 3,
      (Math.random() - 0.5) * 8
    ),
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() - 0.5) * 0.012,
    scale: Math.random() * 1.5 + 0.5,
    // Opacidad base más alta para que el humo se vea aún cuando
    // las curvas de easing lo atenúan en los extremos
    opacity: Math.random() * 0.45 + 0.2,
    velocity: new Vector3(
      (Math.random() - 0.5) * 0.008,
      Math.random() * 0.012 + 0.005,
      (Math.random() - 0.5) * 0.005,
    ),
    life: 0,
    // Vida más larga para que el fade tenga más espacio temporal
    maxLife: Math.random() * 280 + 160,
  }
}

function getVisibleDimensions() {
  const aspectRatio = window.innerWidth / window.innerHeight
  const fov = 60 * (Math.PI / 180)
  const visibleHeight = 2 * Math.tan(fov / 2) * 15
  return { visibleWidth: visibleHeight * aspectRatio, visibleHeight }
}

function SmokeParticles() {
  const meshRef = useRef<InstancedMesh>(null)
  const smokeTexture = useLoader(TextureLoader, "/textures/Sin título-3.png")

  const particles = useMemo(() => {
    const { visibleWidth, visibleHeight } = getVisibleDimensions()
    return Array.from({ length: 80 }, () => createParticle(visibleWidth, visibleHeight))
  }, [])

  const smokeMaterial = useMemo(() => {
    return new ShaderMaterial({
      uniforms: { map: { value: smokeTexture } },
      vertexShader: smokeVertexShader,
      fragmentShader: smokeFragmentShader,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    })
  }, [smokeTexture])

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return

    const opacities = new Float32Array(particles.length)
    const { visibleWidth, visibleHeight } = getVisibleDimensions()

    particles.forEach((particle, i) => {
      particle.life += 1
      particle.position.add(particle.velocity)
      particle.rotation += particle.rotationSpeed

      const lifeRatio = particle.life / particle.maxLife
      const currentScale = particle.scale * (1 + lifeRatio * 2)

      // ── Fade suave con easing cúbico ──────────────────────────────
      // Fase 1 (0%–25%): fade-in con ease-out cúbico → arranca despacio
      // Fase 2 (25%–65%): opacidad plena
      // Fase 3 (65%–100%): fade-out con ease-in cúbico → termina despacio
      const FADE_IN_END = 0.25
      const FADE_OUT_START = 0.65

      let currentOpacity: number
      if (lifeRatio < FADE_IN_END) {
        currentOpacity = particle.opacity * easeInOutCubic(lifeRatio / FADE_IN_END)
      } else if (lifeRatio < FADE_OUT_START) {
        currentOpacity = particle.opacity
      } else {
        const fadeOutProgress = (lifeRatio - FADE_OUT_START) / (1 - FADE_OUT_START)
        currentOpacity = particle.opacity * easeInOutCubic(1 - fadeOutProgress)
      }

      currentOpacity = Math.max(0, currentOpacity)

      // Reset cuando termina el ciclo o sale por arriba
      if (particle.life >= particle.maxLife || particle.position.y > visibleHeight * 0.7) {
        const p = createParticle(visibleWidth, visibleHeight)
        particle.position.copy(p.position)
        particle.rotation = p.rotation
        particle.rotationSpeed = p.rotationSpeed
        particle.scale = p.scale
        particle.opacity = p.opacity
        particle.velocity.copy(p.velocity)
        particle.life = 0
        particle.maxLife = p.maxLife
        currentOpacity = 0
      }

      const matrix = new Matrix4()
      matrix.makeRotationZ(particle.rotation)
      matrix.scale(new Vector3(currentScale, currentScale, currentScale))
      matrix.setPosition(particle.position)
      mesh.setMatrixAt(i, matrix)
      opacities[i] = currentOpacity
    })

    mesh.instanceMatrix.needsUpdate = true

    const attr = mesh.geometry.attributes.instanceOpacity as InstancedBufferAttribute | undefined
    if (attr) {
      ;(attr.array as Float32Array).set(opacities)
      attr.needsUpdate = true
    } else {
      mesh.geometry.setAttribute("instanceOpacity", new InstancedBufferAttribute(opacities, 1))
    }
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, particles.length]} material={smokeMaterial}>
      <planeGeometry args={[3, 3]} />
    </instancedMesh>
  )
}

function SmokeScene() {
  return (
    <>
      <ambientLight intensity={0.2} />
      <SmokeParticles />
    </>
  )
}

interface SmokeBackgroundProps {
  children?: React.ReactNode
}

export default function SmokeBackground({ children }: SmokeBackgroundProps) {
  return (
    <>
      <div className="smoke-container">
        <Canvas
          className="smoke-canvas"
          camera={{ position: [0, 0, 15], fov: 60 }}
          gl={{ alpha: true, antialias: true }}
        >
          <SmokeScene />
        </Canvas>
      </div>
      {children && <div className="content-overlay">{children}</div>}
    </>
  )
}