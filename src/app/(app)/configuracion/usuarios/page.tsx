import Link from "next/link";

import { requireOwnerAdmin } from "@/features/auth/guards";
import {
  getAssignableSubagents,
  getManagedUsers,
} from "@/features/users/queries";
import { UserCreateForm } from "@/features/users/user-create-form";
import { UserManagementCard } from "@/features/users/user-management-card";

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const { q = "", role = "", status = "" } = await searchParams;
  const [{ user: currentUser }, users, subagents] = await Promise.all([
    requireOwnerAdmin(),
    getManagedUsers(),
    getAssignableSubagents(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/configuracion"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Volver a Configuración
        </Link>
        <h1 className="mt-2 text-3xl font-semibold">Usuarios y roles</h1>
        <p className="mt-1 max-w-3xl text-muted-foreground">
          Creá accesos internos o de Subagentes, definí permisos e inactivá
          usuarios sin borrar su historial.
        </p>
      </div>

      <details className="panel">
        <summary>Crear usuario</summary>

        <p className="mb-5 mt-1 text-sm text-muted-foreground">
          La contraseña es temporal y debe comunicarse por un canal seguro.
        </p>
        <UserCreateForm />
      </details>
      <details className="panel">
        <summary>Permisos por rol</summary>
        <div className="mt-3 grid gap-3 text-sm md:grid-cols-2 xl:grid-cols-4">
          <div>
            <p className="font-medium">Propietario</p>
            <p className="text-muted-foreground">
              Operación completa, configuración y usuarios.
            </p>
          </div>
          <div>
            <p className="font-medium">Operador</p>
            <p className="text-muted-foreground">
              Rendiciones, Subagentes, Caja, cierres y reportes.
            </p>
          </div>
          <div>
            <p className="font-medium">Visor</p>
            <p className="text-muted-foreground">
              Solo Dashboard y Reportes, sin modificaciones.
            </p>
          </div>
          <div>
            <p className="font-medium">Subagente</p>
            <p className="text-muted-foreground">
              Solo sus máquinas, rendiciones, cuenta corriente y saldos.
            </p>
          </div>
        </div>
      </details>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Usuarios existentes</h2>
          <p className="text-sm text-muted-foreground">
            El historial se conserva aunque un acceso quede inactivo.
          </p>
        </div>
        <form className="filters">
          <label>
            Nombre o correo
            <input name="q" className="field" defaultValue={q} />
          </label>
          <label>
            Rol
            <select className="field" name="role" defaultValue={role}>
              <option value="">Todos</option>
              <option value="owner_admin">Propietario</option>
              <option value="cash_operator">Operador</option>
              <option value="subagent">Subagente</option>
              <option value="viewer">Visor</option>
            </select>
          </label>
          <label>
            Estado
            <select name="status" className="field" defaultValue={status}>
              <option value="">Todos</option>
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
          </label>
          <button className="field">Buscar</button>
        </form>
        {users
          .filter(
            (u) =>
              (!status || u.status === status) &&
              (!role || u.role === role) &&
              (u.full_name + " " + u.email)
                .toLowerCase()
                .includes(q.toLowerCase()),
          )
          .map((user) => (
            <UserManagementCard
              key={user.id}
              currentUserId={currentUser.id}
              user={{
                id: user.id,
                email: user.email,
                fullName: user.full_name,
                role: user.role,
                status: user.status,
              }}
              alertPreferences={
                user.alert_preferences ?? {
                  overdue_alerts_enabled: true,
                  overdue_lookback_days: 45,
                  overdue_min_days: 1,
                }
              }
              subagents={subagents}
              assignedSubagentIds={user.subagent_links
                .filter((link) => link.status === "active")
                .map((link) => link.subagent_id)}
            />
          ))}
      </section>
    </div>
  );
}

export const metadata = { title: "Usuarios y roles" };
