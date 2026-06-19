import SmokeBackground from "@/components/smoke-background"

export default function Home() {
  return (
    <SmokeBackground>
      <div className="demo-content">
        <h1 className="demo-title">Smoke Background</h1>
        <p className="demo-subtitle">Un fondo animado con humo usando Three.js</p>
      </div>
    </SmokeBackground>
  )
}
