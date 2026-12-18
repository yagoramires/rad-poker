import { Window } from '../components/Window'
import { useAuth } from '../hooks/useAuth'

export default function Login() {
  const { signIn, error } = useAuth()
  return (
    <div className="min-h-dvh flex items-center justify-center p-4">
      <Window title="RadPoker - Entrar" icon="🎴" maxWidth="400px">
        <div className="flex flex-col items-center gap-3 p-4 text-[11px]">
          <button
            onClick={signIn}
            className="bg-win98-gray border-2 border-win98-white border-r-win98-dark-gray border-b-win98-dark-gray px-4 py-1 font-bold cursor-pointer active:border-win98-dark-gray active:border-r-win98-white active:border-b-win98-white"
          >
            Entrar com Google
          </button>
          {error && <div role="alert" className="text-red-700 font-bold text-center">{error}</div>}
          <div className="text-win98-dark-gray text-center">Acesso restrito a contas @radhark.tech</div>
        </div>
      </Window>
    </div>
  )
}
