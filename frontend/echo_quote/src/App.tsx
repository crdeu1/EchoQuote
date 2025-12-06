import TranscriptionComponent from './components/transcription_component'

function App() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-indigo-50 py-12">
      <div className="max-w-6xl mx-auto px-6">
        <header className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-lg shadow-md flex items-center justify-center text-white font-bold">EQ</div>
            <div>
              <h1 className="text-2xl font-semibold text-slate-800">EchoQuote</h1>
              <p className="text-sm text-slate-500">Realtime transcription powered by OpenAI Realtime</p>
            </div>
          </div>
          <nav className="text-sm text-slate-600">
            <a className="mr-4 hover:text-slate-800" href="#">Home</a>
            <a className="mr-4 hover:text-slate-800" href="#">Docs</a>
            <a className="hover:text-slate-800" href="#">About</a>
          </nav>
        </header>

        <main>
          <TranscriptionComponent />
        </main>
      </div>
    </div>
  )
}

export default App
