import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./compartido/contexto/AuthContext";
import { PreciosProvider } from "./compartido/contexto/PreciosContext";
import EstadoNube from "./compartido/componentes/EstadoNube";
import { ReservasProvider } from "./compartido/contexto/ReservasContext";
import LoginPage from "./compartido/componentes/LoginPage";
import NavBar from "./compartido/componentes/NavBar";
import InstalarApp from "./compartido/componentes/InstalarApp";
import ReservasPage from "./modulos/reservas/ReservasPage";
import PostvisitaPage from "./modulos/postvisita/PostvisitaPage";
import CocinaPage from "./modulos/cocina/CocinaPage";
import HospedajePage from "./modulos/hospedaje/HospedajePage";
import FinancieroPage from "./modulos/financiero/FinancieroPage";
import InformeMensual from "./modulos/financiero/InformeMensual";
import AsistentePage from "./modulos/asistente/AsistentePage";
import GaleriaWebPage from "./modulos/marketing/galeria/GaleriaWebPage";
import EditorVideoPage from "./modulos/marketing/editor/EditorVideoPage";
import AgentePage from "./modulos/marketing/agente/AgentePage";
import AnimadoPage from "./modulos/marketing/animado/AnimadoPage";
import CinePage from "./modulos/marketing/cine/CinePage";
import OficinaPage from "./modulos/marketing/oficina/OficinaPage";
import CavipetrolPage from "./modulos/marketing/cavipetrol/CavipetrolPage";
import GuionPropioPage from "./modulos/marketing/guion/GuionPropioPage";
import Devoluciones from "./modulos/financiero/Devoluciones";
import CotizacionesPage from "./modulos/comercial/CotizacionesPage";
import PreciosPage from "./modulos/comercial/PreciosPage";
import TiendaPage from "./modulos/tienda/TiendaPage";
import EncuestasPage from "./modulos/encuestas/EncuestasPage";
import VentasContenidoPage from "./modulos/marketing/ventas/VentasContenidoPage";
import ListaTomasPage from "./modulos/marketing/tomas/ListaTomasPage";

function AppContent() {
  const { usuario, loading } = useAuth();

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ background: "rgb(var(--fondo))" }}
      >
        <span className="text-green-400 text-lg">Cargando...</span>
      </div>
    );
  }

  if (!usuario) return <LoginPage />;

  return (
    <PreciosProvider>
    <ReservasProvider>
      <HashRouter>
        <div className="min-h-screen relative">
          <NavBar />
          <InstalarApp />
          <EstadoNube />
          <main className="main-content">
            <Routes>
              <Route path="/" element={<Navigate to="/reservas" replace />} />
              <Route path="/nueva" element={<Navigate to="/cotizaciones" replace />} />
              <Route path="/reservas" element={<ReservasPage />} />
              <Route path="/postvisita" element={<PostvisitaPage />} />
              <Route path="/cocina" element={<CocinaPage />} />
              <Route path="/hospedaje" element={<HospedajePage />} />
              <Route path="/financiero" element={<FinancieroPage />} />
              <Route path="/informe" element={<InformeMensual />} />
              <Route path="/asistente" element={<AsistentePage />} />
              <Route path="/marketing" element={<OficinaPage />} />
              <Route path="/marketing/galeria-web" element={<GaleriaWebPage />} />
              <Route path="/marketing/editor-video" element={<EditorVideoPage />} />
              <Route path="/marketing/agente" element={<AgentePage />} />
              <Route path="/marketing/animado" element={<AnimadoPage />} />
              <Route path="/marketing/cine" element={<CinePage />} />
              <Route path="/marketing/oficina" element={<OficinaPage />} />
              <Route path="/marketing/cavipetrol" element={<CavipetrolPage />} />
              <Route path="/marketing/guion" element={<GuionPropioPage />} />
              <Route path="/marketing/ventas" element={<VentasContenidoPage />} />
              <Route path="/marketing/tomas" element={<ListaTomasPage />} />
              <Route path="/devoluciones" element={<Devoluciones />} />
              <Route path="/cotizaciones" element={<CotizacionesPage />} />
              <Route path="/precios" element={<PreciosPage />} />
              <Route path="/tienda" element={<TiendaPage />} />
              <Route path="/encuestas" element={<EncuestasPage />} />
              <Route path="*" element={<Navigate to="/reservas" replace />} />
            </Routes>
          </main>
        </div>
      </HashRouter>
    </ReservasProvider>
    </PreciosProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
