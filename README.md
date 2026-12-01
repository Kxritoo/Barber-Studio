# 💈 BarberStudio — Plataforma SaaS de Agendamiento para Barberías

**BarberStudio** es una aplicación web *mobile-first* diseñada para digitalizar la agenda diaria de barberías independientes y cadenas de locales, eliminando cuadernos físicos, cruces de horarios y llamadas repetitivas.

Funciona bajo una arquitectura **SaaS Multiempresa (Multi-tenant)** donde cada barbería opera con su propia marca, catálogo de barberos, enlace público independiente y aislamiento total de datos.

---

## ✨ Funcionalidades Principales

### 1. Vista Pública de Agendamiento (`/?empresa=<slug>`)
* **Identidad por sede:** Carga dinámicamente el nombre comercial, contacto de WhatsApp y equipo activo de cada barbería mediante el parámetro `?empresa=slug`.
* **Reserva en 4 pasos:** Selección de servicio (con precio en COP y duración), elección de barbero específico o *"Cualquiera disponible"*, consulta de franjas horarias libres en tiempo real y confirmación sin necesidad de registro para el cliente.
* **Pago en el local:** Confirmación inmediata con aviso claro de pago presencial (efectivo, Nequi o Daviplata).

### 2. Panel Administrativo por Roles (`/admin`)
* **Control de acceso y roles:**
  * **Superadmin (`superadmin`):** Administración principal de la plataforma para registrar nuevas barberías, gestionar planes, suspender/reactivar cuentas y asignar administradores.
  * **Administrador de sede (`admin`):** Configuración de marca comercial, número de WhatsApp y gestión de barberos activos/inactivos de su local.
  * **Barbero (`usuario`):** Consulta de la agenda cronológica del día, filtro por barbero/fecha y actualización de estados (`Pendiente`, `Completada`, `Cancelada`).
* **Turnos rápidos (Walk-in):** Modal para registrar al instante clientes que llegan sin cita previa o agendan por teléfono.
* **Resumen financiero diario:** Cálculo automático de turnos pendientes por cobrar y total ganado en el día.

### 3. Asistente Interno con IA (Gemini)
* Chat integrado en el panel administrativo conectado a los turnos de la sede para consultar disponibilidad, métricas del día y ejecutar cambios de estado en las citas previa confirmación del usuario.

---

## 🛠️ Stack Tecnológico

* **Frontend:** React, TypeScript, TanStack Router, Tailwind CSS.
* **Backend & Base de Datos:** Supabase (PostgreSQL, Authentication, Row Level Security y funciones RPC).
* **Inteligencia Artificial:** Google Gemini API (`Function Calling`).
* **Despliegue:** Vercel (Producción y vistas previas por rama).

---

## 🔒 Arquitectura Multiempresa y Seguridad

* **Aislamiento por inquilino (`tenant`):** Las tablas `barberos` y `turnos` están vinculadas mediante `empresa_id` a la tabla maestra `empresas`.
* **Políticas RLS (Row Level Security):** Cada usuario autenticado accede únicamente a los registros de su barbería asignada en `perfiles`, mientras que las consultas públicas de horarios ocupados se ejecutan mediante funciones `SECURITY DEFINER` (`turnos_ocupados`) sin exponer datos personales de los clientes.

---

## 🚀 Instalación y Ejecución Local

1. Clona el repositorio e instala las dependencias:
   ```bash
   git clone <url-del-repositorio>
   cd barber-studio
   npm install
