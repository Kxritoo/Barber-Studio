import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, useEffect, useRef } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  HORAS,
  SERVICIOS,
  formatFechaLarga,
  formatPesos,
  hoyISO,
} from "@/lib/barber-store";
import { supabase } from "@/lib/supabase";
import { Login } from "@/components/Login";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Panel del día — BarberStudio" },
      {
        name: "description",
        content:
          "Panel interno de BarberStudio: agenda del día, estados de turnos y registro de walk-ins.",
      },
      { property: "og:title", content: "Panel del día — BarberStudio" },
      {
        property: "og:description",
        content: "Agenda del día, estados de turnos y turnos rápidos para el equipo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Admin,
});

const badge: Record<string, string> = {
  Pendiente: "bg-warning/15 text-warning border-warning/40",
  Completada: "bg-success/15 text-success border-success/40",
  Cancelada: "bg-destructive/15 text-destructive border-destructive/40",
};

const etiquetaRol: Record<string, string> = {
  superadmin: "Superadmin",
  admin: "Administrador",
  usuario: "Barbero",
};

// ─────────────────────────────────────────────
// PUERTA DE ENTRADA: sin sesión → Login
// ─────────────────────────────────────────────
function Admin() {
  const [sesion, setSesion] = useState<Session | null>(null);
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSesion(data.session);
      setVerificando(false);
    });

    const { data: suscripcion } = supabase.auth.onAuthStateChange((_evento, nuevaSesion) => {
      setSesion(nuevaSesion);
    });

    return () => suscripcion.subscription.unsubscribe();
  }, []);

  if (verificando) {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm items-center justify-center px-6">
        <p className="text-sm text-muted-foreground">Verificando sesión...</p>
      </main>
    );
  }

  if (!sesion) return <Login />;

  return <Agenda onSalir={() => supabase.auth.signOut()} />;
}

function Agenda({ onSalir }: { onSalir: () => void }) {
  const [perfil, setPerfil] = useState<any>(null);
  const [empresaActual, setEmpresaActual] = useState<any>(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(true);
  const [vista, setVista] = useState<"agenda" | "mi-empresa" | "superadmin">("agenda");

  const [citas, setCitas] = useState<any[]>([]);
  const [barberosDB, setBarberosDB] = useState<any[]>([]);
  const [fecha, setFecha] = useState(hoyISO());
  const [filtroBarbero, setFiltroBarbero] = useState("todos");
  const [modal, setModal] = useState(false);

  const cargarDatosAdmin = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data: perfData } = await supabase
      .from("perfiles")
      .select("*, empresas(*)")
      .eq("id", user.id)
      .single();

    if (perfData) {
      setPerfil(perfData);
      setEmpresaActual(perfData.empresas);
    }
    setCargandoPerfil(false);

    const { data: turnosData } = await supabase.from("turnos").select("*");
    if (turnosData) setCitas(turnosData);

    const { data: barberosData } = await supabase.from("barberos").select("*");
    if (barberosData) setBarberosDB(barberosData);
  };

  useEffect(() => {
    cargarDatosAdmin();
  }, []);

  const cambiarEstado = async (id: string, nuevoEstado: string) => {
    const { error } = await supabase
      .from("turnos")
      .update({ estado: nuevoEstado })
      .eq("id", id);

    if (!error) {
      cargarDatosAdmin();
    }
  };

  const nombreBarberoUuid = (uuid: string) => {
    const b = barberosDB.find((item) => item.id === uuid);
    return b ? b.nombre : "Barbero";
  };

  const delDia = useMemo(() => {
    return citas
      .filter((c) => c.fecha === fecha)
      .filter((c) => {
        if (filtroBarbero === "todos") return true;
        return c.barbero_id === filtroBarbero;
      })
      .sort((a, b) => (a.hora || "").localeCompare(b.hora || ""));
  }, [citas, fecha, filtroBarbero]);

  const pendientes = delDia.filter((c) => c.estado === "Pendiente").length;
  const porCobrar = delDia
    .filter((c) => c.estado === "Pendiente")
    .reduce((total, c) => total + (c.precio ?? 0), 0);
  const totalGanado = delDia
    .filter((c) => c.estado === "Completada")
    .reduce((total, c) => total + (c.precio ?? 0), 0);

  if (cargandoPerfil) {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm items-center justify-center px-6">
        <p className="text-sm text-muted-foreground">Cargando perfil y permisos...</p>
      </main>
    );
  }

  if (!perfil || !perfil.activo) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <h1 className="gold-text text-2xl font-bold">Acceso sin perfil asignado</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tu usuario aún no está vinculado a ninguna barbería o está inactivo. Contacta al
          administrador principal.
        </p>
        <button
          onClick={onSalir}
          className="mt-5 rounded-lg border border-destructive/50 px-4 py-2 text-xs text-destructive"
        >
          Cerrar sesión
        </button>
      </main>
    );
  }

  if (empresaActual?.estado === "suspendida" && perfil.rol !== "superadmin") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <h1 className="text-2xl font-bold text-destructive">Suscripción Suspendida</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          La cuenta de <strong>{empresaActual.nombre}</strong> se encuentra temporalmente
          suspendida. Comunícate con soporte para reactivar el servicio.
        </p>
        <button
          onClick={onSalir}
          className="mt-5 rounded-lg border border-border px-4 py-2 text-xs text-muted-foreground"
        >
          Cerrar sesión
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-5 pb-28">
      <header className="flex items-start justify-between gap-3 py-6">
        <div>
          <p className="text-xs tracking-[0.25em] text-primary uppercase">
            {empresaActual?.nombre || "BARBERSTUDIO"} · {etiquetaRol[perfil.rol] || perfil.rol}
          </p>
          <h1 className="text-3xl capitalize">{formatFechaLarga(fecha)}</h1>
          {vista === "agenda" && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>
                {delDia.length} turnos · {pendientes} pendientes
              </span>
              <span className="rounded-full border border-primary/50 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                Por cobrar {formatPesos(porCobrar)}
              </span>
              <span className="rounded-full border border-success/40 bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
                Total ganado {formatPesos(totalGanado)}
              </span>
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <a
            href={empresaActual?.slug ? `/?empresa=${empresaActual.slug}` : "/"}
            className="rounded-lg border border-border px-3 py-2 text-center text-xs text-muted-foreground"
          >
            Vista cliente
          </a>
          <button
            onClick={onSalir}
            className="rounded-lg border border-destructive/50 px-3 py-2 text-xs text-destructive"
          >
            Cerrar sesión
          </button>
        </div>
      </header>

      {/* Navegación por roles */}
      <nav className="mb-5 flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          onClick={() => setVista("agenda")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            vista === "agenda"
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-muted-foreground hover:text-foreground"
          }`}
        >
          Agenda del día
        </button>

        {(perfil.rol === "admin" || perfil.rol === "superadmin") && (
          <button
            onClick={() => setVista("mi-empresa")}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              vista === "mi-empresa"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            Configurar Barbería
          </button>
        )}

        {perfil.rol === "superadmin" && (
          <button
            onClick={() => setVista("superadmin")}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              vista === "superadmin"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            Administración Principal
          </button>
        )}
      </nav>

      {vista === "agenda" && (
        <>
          <PruebaIABasica citas={citas} barberos={barberosDB} onCambio={cargarDatosAdmin} />

          <div className="card-surface space-y-3 p-4">
            <label className="block text-xs text-muted-foreground">
              Fecha
              <input
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="mt-1 w-full rounded-lg border border-input bg-secondary px-3 py-3 text-base text-foreground outline-none focus:border-primary"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {[{ id: "todos", nombre: "Todos" }, ...barberosDB].map((b) => (
                <button
                  key={b.id}
                  onClick={() => setFiltroBarbero(b.id)}
                  className={`rounded-full border px-4 py-2 text-sm font-semibold ${
                    filtroBarbero === b.id
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {b.nombre}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {delDia.length === 0 && (
              <p className="card-surface p-6 text-center text-sm text-muted-foreground">
                No hay turnos para este filtro.
              </p>
            )}
            {delDia.map((c) => (
              <TarjetaCita
                key={c.id}
                cita={c}
                nombreBarb={nombreBarberoUuid(c.barbero_id)}
                onEstado={cambiarEstado}
              />
            ))}
          </div>

          <button
            onClick={() => setModal(true)}
            className="fixed bottom-5 left-1/2 w-[min(90%,36rem)] -translate-x-1/2 rounded-xl bg-primary py-4 text-base font-bold text-primary-foreground shadow-gold"
          >
            + Turno rápido / Walk-in
          </button>

          {modal && empresaActual && (
            <ModalCitaRapida
              fecha={fecha}
              empresaId={empresaActual.id}
              barberosDB={barberosDB}
              onClose={() => {
                setModal(false);
                cargarDatosAdmin();
              }}
            />
          )}
        </>
      )}

      {vista === "mi-empresa" && empresaActual && (
        <PanelAdminEmpresa
          empresa={empresaActual}
          barberos={barberosDB}
          onCambio={cargarDatosAdmin}
        />
      )}

      {vista === "superadmin" && perfil.rol === "superadmin" && <PanelSuperadmin />}
    </main>
  );
}

// ─────────────────────────────────────────────
// PANEL DEL ADMINISTRADOR DE CADA BARBERÍA
// ─────────────────────────────────────────────
function PanelAdminEmpresa({
  empresa,
  barberos,
  onCambio,
}: {
  empresa: any;
  barberos: any[];
  onCambio: () => void;
}) {
  const [nombreEmpresa, setNombreEmpresa] = useState(empresa.nombre || "");
  const [whatsapp, setWhatsapp] = useState(empresa.whatsapp || "");
  const [nuevoBarbero, setNuevoBarbero] = useState("");
  const [especialidad, setEspecialidad] = useState("Corte y Barba");
  const [mensaje, setMensaje] = useState("");

  const guardarDatosEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombreEmpresa.trim()) return;
    const { error } = await supabase
      .from("empresas")
      .update({ nombre: nombreEmpresa.trim(), whatsapp: whatsapp.trim() })
      .eq("id", empresa.id);

    if (error) return setMensaje(`Error: ${error.message}`);
    setMensaje("Datos de la barbería actualizados correctamente.");
    onCambio();
  };

  const agregarBarbero = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoBarbero.trim()) return;
    const { error } = await supabase.from("barberos").insert([
      {
        empresa_id: empresa.id,
        nombre: nuevoBarbero.trim(),
        especialidad: especialidad.trim() || "Corte y Barba",
        activo: true,
      },
    ]);
    if (error) return setMensaje(`Error: ${error.message}`);
    setNuevoBarbero("");
    setMensaje("Barbero agregado al equipo.");
    onCambio();
  };

  const toggleBarberoActivo = async (barbero: any) => {
    await supabase
      .from("barberos")
      .update({ activo: !barbero.activo })
      .eq("id", barbero.id);
    onCambio();
  };

  return (
    <div className="space-y-5">
      {mensaje && (
        <div className="rounded-lg border border-primary/40 bg-primary/10 p-3 text-xs text-primary">
          {mensaje}
        </div>
      )}

      <form onSubmit={guardarDatosEmpresa} className="card-surface space-y-3 p-4">
        <h2 className="text-lg font-bold">Identidad y Marca de la Barbería</h2>
        <p className="text-xs text-muted-foreground">
          Enlace público para tus clientes:{" "}
          <span className="font-mono text-primary">/?empresa={empresa.slug}</span>
        </p>
        <div>
          <label className="text-xs text-muted-foreground">Nombre comercial</label>
          <input
            value={nombreEmpresa}
            onChange={(e) => setNombreEmpresa(e.target.value)}
            className="mt-1 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="text-xs text-muted-foreground">Número de WhatsApp (con 57)</label>
          <input
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            className="mt-1 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </div>
        <button className="rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground">
          Guardar configuración
        </button>
      </form>

      <div className="card-surface space-y-3 p-4">
        <h2 className="text-lg font-bold">Equipo de Barberos</h2>
        <form onSubmit={agregarBarbero} className="flex flex-col gap-2 sm:flex-row">
          <input
            value={nuevoBarbero}
            onChange={(e) => setNuevoBarbero(e.target.value)}
            placeholder="Nombre del barbero"
            className="flex-1 rounded-lg border border-input bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <input
            value={especialidad}
            onChange={(e) => setEspecialidad(e.target.value)}
            placeholder="Especialidad"
            className="flex-1 rounded-lg border border-input bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <button className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground">
            + Agregar
          </button>
        </form>

        <ul className="space-y-2 pt-2 text-sm">
          {barberos.map((b) => (
            <li
              key={b.id}
              className="flex items-center justify-between rounded-lg border border-border p-3"
            >
              <div>
                <p className="font-semibold">{b.nombre}</p>
                <p className="text-xs text-muted-foreground">{b.especialidad || "Barbero"}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleBarberoActivo(b)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  b.activo
                    ? "bg-success/15 text-success"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {b.activo ? "Activo" : "Inactivo"}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// PANEL DE ADMINISTRACIÓN PRINCIPAL (SUPERADMIN)
// ─────────────────────────────────────────────
function PanelSuperadmin() {
  const [empresas, setEmpresas] = useState<any[]>([]);
  const [nombre, setNombre] = useState("");
  const [slug, setSlug] = useState("");
  const [whatsapp, setWhatsapp] = useState("573001234567");
  const [plan, setPlan] = useState("pro");

  const [empresaSeleccionada, setEmpresaSeleccionada] = useState("");
  const [adminNombre, setAdminNombre] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [feedback, setFeedback] = useState("");

  const cargarEmpresas = async () => {
    const { data } = await supabase
      .from("empresas")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) setEmpresas(data);
  };

  useEffect(() => {
    cargarEmpresas();
  }, []);

  const crearEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !slug.trim()) return;
    const slugLimpio = slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, "-");

    const { error } = await supabase.from("empresas").insert([
      {
        nombre: nombre.trim(),
        slug: slugLimpio,
        whatsapp: whatsapp.trim() || "573001234567",
        plan,
        estado: "activa",
      },
    ]);

    if (error) return setFeedback(`Error creando empresa: ${error.message}`);
    setNombre("");
    setSlug("");
    setFeedback(`Empresa creada. Su enlace público es /?empresa=${slugLimpio}`);
    cargarEmpresas();
  };

  const cambiarEstadoEmpresa = async (id: string, estadoActual: string) => {
    const nuevoEstado = estadoActual === "suspendida" ? "activa" : "suspendida";
    await supabase.from("empresas").update({ estado: nuevoEstado }).eq("id", id);
    cargarEmpresas();
  };

  const vincularAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empresaSeleccionada || !adminEmail.trim()) return;

    const { error } = await supabase.rpc("asignar_admin_empresa", {
      p_email: adminEmail.trim(),
      p_empresa_id: empresaSeleccionada,
      p_nombre: adminNombre.trim() || "Administrador",
    });

    if (error) return setFeedback(`Error asignando admin: ${error.message}`);
    setFeedback(`Administrador ${adminEmail} asignado correctamente.`);
    setAdminEmail("");
    setAdminNombre("");
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-lg border border-primary/40 bg-primary/10 p-3 text-xs text-primary">
          {feedback}
        </div>
      )}

      <form onSubmit={crearEmpresa} className="card-surface space-y-3 p-4">
        <h2 className="text-lg font-bold">1. Registrar Nueva Empresa (Tenant)</h2>
        <input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Nombre de la barbería (ej: Barbería Don Luis)"
          className="w-full rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary"
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="Ruta / slug (ej: don-luis)"
            className="rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary"
          />
          <select
            value={plan}
            onChange={(e) => setPlan(e.target.value)}
            className="rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary"
          >
            <option value="basico">Plan Básico</option>
            <option value="pro">Plan Pro (con IA)</option>
          </select>
        </div>
        <button className="w-full rounded-lg bg-primary py-3 text-xs font-bold text-primary-foreground">
          Crear Empresa
        </button>
      </form>

      <form onSubmit={vincularAdmin} className="card-surface space-y-3 p-4">
        <h2 className="text-lg font-bold">2. Asignar Administrador Principal</h2>
        <p className="text-xs text-muted-foreground">
          Primero crea el usuario en Supabase Authentication y luego vincúlalo aquí como dueño/admin
          de su barbería.
        </p>
        <select
          value={empresaSeleccionada}
          onChange={(e) => setEmpresaSeleccionada(e.target.value)}
          className="w-full rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary"
        >
          <option value="">Selecciona una barbería...</option>
          {empresas.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.nombre} (/{emp.slug})
            </option>
          ))}
        </select>
        <input
          value={adminNombre}
          onChange={(e) => setAdminNombre(e.target.value)}
          placeholder="Nombre del dueño / administrador"
          className="w-full rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary"
        />
        <input
          type="email"
          value={adminEmail}
          onChange={(e) => setAdminEmail(e.target.value)}
          placeholder="Correo registrado en Supabase Auth"
          className="w-full rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary"
        />
        <button className="w-full rounded-lg bg-primary py-3 text-xs font-bold text-primary-foreground">
          Asignar como Administrador
        </button>
      </form>

      <div className="card-surface space-y-3 p-4">
        <h2 className="text-lg font-bold">Empresas Registradas ({empresas.length})</h2>
        {empresas.map((emp) => (
          <div
            key={emp.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm"
          >
            <div>
              <p className="font-semibold">{emp.nombre}</p>
              <p className="text-xs text-muted-foreground">
                <a href={`/?empresa=${emp.slug}`} className="text-primary underline">
                  /?empresa={emp.slug}
                </a>{" "}
                · Plan {emp.plan} ·{" "}
                <span
                  className={
                    emp.estado === "suspendida" ? "font-semibold text-destructive" : "text-success"
                  }
                >
                  {emp.estado}
                </span>
              </p>
            </div>
            <button
              onClick={() => cambiarEstadoEmpresa(emp.id, emp.estado)}
              className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-secondary"
            >
              {emp.estado === "suspendida" ? "Reactivar" : "Suspender"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function TarjetaCita({
  cita,
  nombreBarb,
  onEstado,
}: {
  cita: any;
  nombreBarb: string;
  onEstado: (id: string, estado: string) => void;
}) {
  return (
    <article className="card-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-2xl text-primary">{cita.hora?.substring(0, 5)}</p>
          <p className="font-semibold">{cita.cliente_nombre}</p>
          <p className="text-xs text-muted-foreground">
            {cita.servicio} · {nombreBarb} · {formatPesos(cita.precio)}
          </p>
          {cita.cliente_telefono && (
            <a href={`tel:${cita.cliente_telefono}`} className="text-xs text-primary underline">
              {cita.cliente_telefono}
            </a>
          )}
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
            badge[cita.estado] || "bg-secondary text-foreground"
          }`}
        >
          {cita.estado}
        </span>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          onClick={() => onEstado(cita.id, "Completada")}
          disabled={cita.estado === "Completada"}
          className="flex-1 rounded-lg border border-success/50 py-2.5 text-sm font-semibold text-success disabled:opacity-40"
        >
          Completada
        </button>
        <button
          onClick={() => onEstado(cita.id, "Pendiente")}
          disabled={cita.estado === "Pendiente"}
          className="flex-1 rounded-lg border border-border py-2.5 text-sm font-semibold text-muted-foreground disabled:opacity-40"
        >
          Pendiente
        </button>
        <button
          onClick={() => onEstado(cita.id, "Cancelada")}
          disabled={cita.estado === "Cancelada"}
          className="flex-1 rounded-lg border border-destructive/50 py-2.5 text-sm font-semibold text-destructive disabled:opacity-40"
        >
          Cancelar
        </button>
      </div>
    </article>
  );
}

function ModalCitaRapida({
  fecha,
  empresaId,
  barberosDB,
  onClose,
}: {
  fecha: string;
  empresaId: string;
  barberosDB: any[];
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    cliente: "",
    telefono: "",
    barberoId: barberosDB[0]?.id || "",
    servicioId: "corte",
    hora: "",
    fecha,
  });
  const [error, setError] = useState("");

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.cliente.trim().length < 3) return setError("Escribe el nombre del cliente.");
    if (!form.barberoId) return setError("Selecciona un barbero.");
    if (!form.hora) return setError("Selecciona la hora.");

    const servicioObj = SERVICIOS.find((s) => s.id === form.servicioId);

    const { error: dbError } = await supabase.from("turnos").insert([
      {
        empresa_id: empresaId,
        fecha: form.fecha,
        hora: form.hora,
        barbero_id: form.barberoId,
        servicio: servicioObj?.nombre || form.servicioId,
        precio: servicioObj?.precio || 0,
        cliente_nombre: form.cliente.trim(),
        cliente_telefono: form.telefono.trim() || null,
        estado: "Pendiente",
        es_walk_in: true,
      },
    ]);

    if (dbError) {
      return setError(`Error: ${dbError.message}`);
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/70 p-0 sm:items-center sm:p-6">
      <form
        onSubmit={guardar}
        className="max-h-[90vh] w-full overflow-y-auto rounded-t-2xl border border-border bg-card p-5 sm:mx-auto sm:max-w-md sm:rounded-2xl"
      >
        <h2 className="text-2xl">Turno rápido</h2>
        <p className="mb-4 text-xs text-muted-foreground">
          Para clientes que llaman o llegan caminando.
        </p>
        <div className="space-y-3">
          <input
            value={form.cliente}
            onChange={(e) => setForm({ ...form, cliente: e.target.value })}
            maxLength={80}
            placeholder="Nombre del cliente"
            className="w-full rounded-lg border border-input bg-secondary px-4 py-3 outline-none focus:border-primary"
          />
          <input
            value={form.telefono}
            onChange={(e) => setForm({ ...form, telefono: e.target.value })}
            maxLength={20}
            inputMode="tel"
            placeholder="Celular (opcional)"
            className="w-full rounded-lg border border-input bg-secondary px-4 py-3 outline-none focus:border-primary"
          />
          <select
            value={form.servicioId}
            onChange={(e) => setForm({ ...form, servicioId: e.target.value })}
            className="w-full rounded-lg border border-input bg-secondary px-4 py-3 outline-none focus:border-primary"
          >
            {SERVICIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre} · {formatPesos(s.precio)}
              </option>
            ))}
          </select>
          <select
            value={form.barberoId}
            onChange={(e) => setForm({ ...form, barberoId: e.target.value })}
            className="w-full rounded-lg border border-input bg-secondary px-4 py-3 outline-none focus:border-primary"
          >
            <option value="">Selecciona barbero...</option>
            {barberosDB.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              value={form.fecha}
              onChange={(e) => setForm({ ...form, fecha: e.target.value })}
              className="rounded-lg border border-input bg-secondary px-3 py-3 outline-none focus:border-primary"
            />
            <select
              value={form.hora}
              onChange={(e) => setForm({ ...form, hora: e.target.value })}
              className="rounded-lg border border-input bg-secondary px-3 py-3 outline-none focus:border-primary"
            >
              <option value="">Hora</option>
              {HORAS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-border py-3.5 font-semibold text-muted-foreground"
          >
            Cerrar
          </button>
          <button className="flex-1 rounded-lg bg-primary py-3.5 font-bold text-primary-foreground">
            Guardar turno
          </button>
        </div>
      </form>
    </div>
  );
}

// ─────────────────────────────────────────────
// ASISTENTE IA (GEMINI) CON CHAT Y ACCIONES
// ─────────────────────────────────────────────

type Mensaje = { rol: "user" | "ia" | "error"; texto: string };
type Accion = {
  id: string;
  estado: string;
  resumen: string;
  descripcion: string;
};

const MODELOS_GEMINI = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"];
const ESTADOS_VALIDOS = ["Cancelada", "Completada", "Pendiente"];
const VERBOS: Record<string, string> = {
  Cancelada: "Cancelar",
  Completada: "Marcar como completado",
  Pendiente: "Volver a pendiente",
};
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

const HERRAMIENTAS = [
  {
    functionDeclarations: [
      {
        name: "cambiar_estado_turno",
        description:
          "Cambia el estado de un turno existente: cancelarlo, marcarlo como completado o devolverlo a pendiente. Úsala SOLO cuando el usuario lo pida de forma explícita.",
        parameters: {
          type: "OBJECT",
          properties: {
            turno_id: {
              type: "STRING",
              description: "El id exacto del turno, tal como aparece en la lista de TURNOS.",
            },
            nuevo_estado: {
              type: "STRING",
              enum: ESTADOS_VALIDOS,
              description: "El nuevo estado del turno.",
            },
          },
          required: ["turno_id", "nuevo_estado"],
        },
      },
    ],
  },
];

function armarContexto(citas: any[], barberos: any[]): string {
  const nombreBarbero = (id: string) =>
    barberos.find((b) => b.id === id)?.nombre ?? "Desconocido";

  const limite = new Date();
  limite.setDate(limite.getDate() - 30);
  const desde = limite.toISOString().slice(0, 10);

  const recientes = citas
    .filter((c) => c.fecha >= desde)
    .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`))
    .slice(0, 300);

  const hoy = hoyISO();
  const horaActual = new Date().toLocaleTimeString("es-CO", {
    timeZone: "America/Bogota",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const deHoy = recientes.filter((c) => c.fecha === hoy);
  const suma = (lista: any[]) => lista.reduce((t, c) => t + (c.precio ?? 0), 0);

  const resumenHoy = [
    `Turnos hoy: ${deHoy.length}`,
    `Pendientes hoy: ${deHoy.filter((c) => c.estado === "Pendiente").length}`,
    `Por cobrar hoy: ${suma(deHoy.filter((c) => c.estado === "Pendiente"))}`,
    `Ganado hoy: ${suma(deHoy.filter((c) => c.estado === "Completada"))}`,
  ].join("\n");

  const lineas = recientes.map((c) => {
    const hora = (c.hora || "").substring(0, 5);
    const atrasado =
      c.fecha === hoy && c.estado === "Pendiente" && hora && hora < horaActual
        ? " | ATRASADO: la hora ya pasó y sigue pendiente"
        : "";
    return `${c.id} | ${c.fecha} | ${hora} | ${c.cliente_nombre} | ${c.servicio} | ${nombreBarbero(c.barbero_id)} | $${c.precio ?? 0} | ${c.estado}${atrasado}`;
  });

  return `Fecha de hoy: ${hoy}
Hora actual (Colombia): ${horaActual}
Barberos: ${barberos.map((b) => b.nombre).join(", ")}

RESUMEN DE HOY:
${resumenHoy}

TURNOS (id | fecha | hora | cliente | servicio | barbero | precio | estado):
${lineas.join("\n") || "No hay turnos registrados."}`;
}

async function preguntarGemini(
  historial: Mensaje[],
  contexto: string
): Promise<{ texto: string; accion?: { id: string; estado: string } }> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) throw new Error("No se encuentra la llave VITE_GEMINI_API_KEY");

  const instrucciones = `Eres el asistente interno de BarberStudio, una barbería. Respondes en español, de forma breve y clara, usando SOLO los datos de abajo. Si la respuesta no está en los datos, di que no tienes esa información. No inventes turnos, clientes ni precios.

Si el usuario te pide cancelar un turno, marcarlo como completado o devolverlo a pendiente, usa la función cambiar_estado_turno con el id EXACTO del turno. Si hay más de un turno que podría coincidir, o no estás seguro de cuál es, pregunta primero. Nunca afirmes que la acción ya se hizo: el usuario debe confirmarla con un botón. Responde con una frase corta explicando qué vas a hacer.

${contexto}`;

  const contents = historial
    .filter((m) => m.rol !== "error" && m.texto.trim())
    .slice(-20)
    .map((m) => ({
      role: m.rol === "user" ? "user" : "model",
      parts: [{ text: m.texto }],
    }));
  while (contents.length && contents[0].role === "model") contents.shift();

  let ultimoError = new Error("No se pudo conectar con Gemini.");

  for (const modelo of MODELOS_GEMINI) {
    for (let intento = 0; intento < 3; intento++) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instrucciones }] },
            contents,
            tools: HERRAMIENTAS,
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        const parts: any[] = data.candidates?.[0]?.content?.parts ?? [];
        const texto = parts
          .filter((p) => !p.thought)
          .map((p) => p.text ?? "")
          .join("")
          .trim();
        const llamada = parts.find((p) => p.functionCall)?.functionCall;

        if (llamada?.name === "cambiar_estado_turno") {
          return {
            texto,
            accion: {
              id: String(llamada.args?.turno_id ?? ""),
              estado: String(llamada.args?.nuevo_estado ?? ""),
            },
          };
        }
        return {
          texto:
            texto ||
            "Gemini no devolvió texto (puede que la respuesta fuera bloqueada).",
        };
      }

      const body = await response.json().catch(() => ({}));
      ultimoError = new Error(body?.error?.message || `Error HTTP ${response.status}`);

      if (response.status === 404) break;
      if ([429, 500, 503].includes(response.status)) {
        await esperar(1000 * 2 ** intento);
        continue;
      }
      throw ultimoError;
    }
  }

  throw ultimoError;
}

function PruebaIABasica({
  citas,
  barberos,
  onCambio,
}: {
  citas: any[];
  barberos: any[];
  onCambio: () => Promise<void> | void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [pregunta, setPregunta] = useState("");
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [cargando, setCargando] = useState(false);
  const [accion, setAccion] = useState<Accion | null>(null);
  const [ejecutando, setEjecutando] = useState(false);
  const finRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensajes, accion, cargando, isOpen]);

  const agregar = (rol: Mensaje["rol"], texto: string) =>
    setMensajes((prev) => [...prev, { rol, texto }]);

  const enviar = async () => {
    const texto = pregunta.trim();
    if (!texto || cargando) return;

    const nuevoHistorial: Mensaje[] = [...mensajes, { rol: "user", texto }];
    setMensajes(nuevoHistorial);
    setPregunta("");
    setAccion(null);
    setCargando(true);

    try {
      const r = await preguntarGemini(nuevoHistorial, armarContexto(citas, barberos));

      if (r.accion) {
        const cita = citas.find((c) => c.id === r.accion!.id);
        if (!cita || !ESTADOS_VALIDOS.includes(r.accion.estado)) {
          agregar(
            "ia",
            r.texto ||
              "No pude identificar ese turno con seguridad. ¿Me dices el nombre del cliente y la hora?"
          );
        } else {
          const nombreB = barberos.find((b) => b.id === cita.barbero_id)?.nombre ?? "Barbero";
          const resumen = `Turno de ${cita.cliente_nombre} a las ${(cita.hora || "").substring(0, 5)} (${nombreB}, ${cita.fecha})`;
          agregar("ia", r.texto || "Puedo hacer ese cambio. Confírmalo aquí abajo:");
          setAccion({
            id: cita.id,
            estado: r.accion.estado,
            resumen,
            descripcion: `${VERBOS[r.accion.estado]}: ${resumen}`,
          });
        }
      } else {
        agregar("ia", r.texto);
      }
    } catch (err: any) {
      const msg: string = err.message || "";
      agregar(
        "error",
        msg.toLowerCase().includes("high demand")
          ? "Gemini está muy ocupado en este momento. Intenta de nuevo en unos segundos."
          : `No se pudo obtener respuesta: ${msg}`
      );
    } finally {
      setCargando(false);
    }
  };

  const confirmar = async () => {
    if (!accion) return;
    setEjecutando(true);
    const { error } = await supabase
      .from("turnos")
      .update({ estado: accion.estado })
      .eq("id", accion.id);
    setEjecutando(false);

    if (error) {
      agregar("error", `No se pudo cambiar el turno: ${error.message}`);
    } else {
      agregar("ia", `✅ Listo. ${accion.resumen} ahora está: ${accion.estado}.`);
      await onCambio();
    }
    setAccion(null);
  };

  const descartar = () => {
    if (!accion) return;
    agregar("ia", "Entendido, no hice ningún cambio.");
    setAccion(null);
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-2xl text-primary-foreground shadow-gold transition-transform hover:scale-105"
        title="Asistente IA"
      >
        ✨
      </button>

      {isOpen && (
        <div className="fixed bottom-24 right-6 z-50 w-[min(90vw,24rem)] rounded-xl border border-primary/30 bg-card p-5 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="gold-text text-lg font-bold">Asistente IA</h3>
            <div className="flex items-center gap-3">
              {mensajes.length > 0 && (
                <button
                  onClick={() => {
                    setMensajes([]);
                    setAccion(null);
                  }}
                  className="text-xs text-muted-foreground underline hover:text-foreground"
                >
                  Borrar chat
                </button>
              )}
              <button
                onClick={() => setIsOpen(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="mb-3 max-h-72 space-y-2 overflow-y-auto pr-1">
            {mensajes.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Pregúntame por los turnos, barberos o ingresos. También puedo cancelar o
                completar un turno si me lo pides (te pediré confirmación).
              </p>
            )}

            {mensajes.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.rol === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-xs ${
                    m.rol === "user"
                      ? "bg-primary text-primary-foreground"
                      : m.rol === "error"
                        ? "border border-destructive/40 bg-destructive/15 text-destructive"
                        : "border border-border bg-secondary text-foreground"
                  }`}
                >
                  {m.texto}
                </div>
              </div>
            ))}

            {cargando && (
              <div className="flex justify-start">
                <div className="rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-muted-foreground">
                  Consultando...
                </div>
              </div>
            )}

            {accion && (
              <div className="rounded-lg border border-primary/50 bg-primary/10 p-3">
                <p className="text-xs font-semibold text-foreground">{accion.descripcion}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    onClick={confirmar}
                    disabled={ejecutando}
                    className="flex-1 rounded-lg bg-primary py-2 text-xs font-bold text-primary-foreground disabled:opacity-50"
                  >
                    {ejecutando ? "Aplicando..." : "Confirmar"}
                  </button>
                  <button
                    onClick={descartar}
                    disabled={ejecutando}
                    className="flex-1 rounded-lg border border-border py-2 text-xs font-semibold text-muted-foreground disabled:opacity-50"
                  >
                    No, cancelar
                  </button>
                </div>
              </div>
            )}

            <div ref={finRef} />
          </div>

          <div className="flex gap-2">
            <input
              value={pregunta}
              onChange={(e) => setPregunta(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && enviar()}
              placeholder="Escribe tu pregunta..."
              className="min-w-0 flex-1 rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
            <button
              onClick={enviar}
              disabled={cargando || !pregunta.trim()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
            >
              Enviar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
