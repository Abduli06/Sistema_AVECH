# DATABASE.md — Arquitectura de Datos y Seguridad (A.V.E.CH.)

**Motor:** PostgreSQL 15+ (Supabase)  
**Migración base:** `supabase/migrations/0001_initial_schema.sql`  

---

## 1. Diagrama Entidad-Relación (Mermaid)

```mermaid
erDiagram
    PERFILES_USUARIO ||--o{ EQUIPOS : "solicita / dirige"
    LIGAS ||--o{ CLUBES : "agrupa"
    LIGAS ||--o{ PERSONAS : "origen"
    LIGAS ||--o{ EQUIPOS : "representa"
    CLUBES ||--o{ EQUIPOS : "pertenece"
    TORNEOS ||--|{ CATEGORIAS_TORNEO : "contiene"
    TORNEOS ||--o{ EQUIPOS : "inscribe"
    CATEGORIAS_TORNEO ||--o{ EQUIPOS : "clasifica"
    EQUIPOS ||--o{ CEDULA_INTEGRANTES : "compone"
    PERSONAS ||--o{ CEDULA_INTEGRANTES : "participa"

    PERFILES_USUARIO {
        uuid id PK
        text nombre_completo
        text correo UK
        rol_sistema_t rol "ADMIN | ENTRENADOR"
        estado_usuario_t estado "ACTIVO | SUSPENDIDO"
    }

    PERSONAS {
        uuid id PK
        varchar curp UK "18 chars oficial"
        text nombres
        text apellido_paterno
        text apellido_materno
        date fecha_nacimiento
        text folio_sired UK "NULL = Pendiente SIRED"
        uuid liga_origen_id FK
        text lugar_residencia
        text foto_path
    }

    TORNEOS {
        uuid id PK
        text nombre
        date fecha_inicio
        boolean edicion_abierta "Interruptor Admin"
        boolean requiere_sired "TRUE = Federado | FALSE = Promocional"
    }

    EQUIPOS {
        uuid id PK
        text nombre
        uuid torneo_id FK
        uuid categoria_id FK
        uuid entrenador_id FK
        estado_equipo_t estado "PENDIENTE_APROBACION | APROBADO | RECHAZADO"
    }

    CEDULA_INTEGRANTES {
        uuid id PK
        uuid equipo_id FK
        uuid persona_id FK
        rol_cedula_t rol_en_equipo
        smallint numero_playera "1..99"
    }
