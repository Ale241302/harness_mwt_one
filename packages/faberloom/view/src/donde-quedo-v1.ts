/**
 * The V1 control inventory, one row per distinct control of the measured 16
 * screens. Generated from `05_capas_v3/INVENTARIO_V1.csv`; each row keeps its
 * original screen, control, destination, and access, plus an anchor when one
 * destination owns it and a reason when it was removed, hidden, folded into a
 * menu, or moved behind Ctrl+K (W5.4).
 * @module @deepseek-ai/dsh-faberloom-view/src/donde-quedo-v1
 */

import type { DondeQuedoRow } from './types.ts'

/** The 239 measured controls, in inventory order. */
export const V1_WHERE_IT_WENT: readonly DondeQuedoRow[] = [
  {
    "id": "v1-001",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Mesa de trabajo · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-002",
    "wave": "V1",
    "control": "Focus",
    "before": "Mesa de trabajo · button",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-003",
    "wave": "V1",
    "control": "Kanban",
    "before": "Mesa de trabajo · button",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-004",
    "wave": "V1",
    "control": "List",
    "before": "Mesa de trabajo · button",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-005",
    "wave": "V1",
    "control": "New task",
    "before": "Mesa de trabajo · button",
    "now": "se queda",
    "happened": "visible en la Mesa",
    "anchor": {
      "kind": "board",
      "label": "visible en la Mesa · New task"
    }
  },
  {
    "id": "v1-006",
    "wave": "V1",
    "control": "Space",
    "before": "Mesa de trabajo · select",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-007",
    "wave": "V1",
    "control": "Account",
    "before": "Mesa de trabajo · select",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-008",
    "wave": "V1",
    "control": "Priority",
    "before": "Mesa de trabajo · select",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-009",
    "wave": "V1",
    "control": "Classify pending",
    "before": "Mesa de trabajo · button",
    "now": "se integra (aviso)",
    "happened": "aviso «N sin clasificar»",
    "reason": "se integra (aviso) · aviso «N sin clasificar»"
  },
  {
    "id": "v1-010",
    "wave": "V1",
    "control": "tarjeta de tarea (prioridad + título)",
    "before": "Mesa de trabajo · button",
    "now": "se queda",
    "happened": "lista de la Mesa",
    "anchor": {
      "kind": "board",
      "label": "lista de la Mesa · tarjeta de tarea (prioridad + título)"
    }
  },
  {
    "id": "v1-011",
    "wave": "V1",
    "control": "Show more · 2044",
    "before": "Mesa de trabajo · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Show more · 2044"
    }
  },
  {
    "id": "v1-012",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Spaces · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-013",
    "wave": "V1",
    "control": "Search",
    "before": "Spaces · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · Search"
    }
  },
  {
    "id": "v1-014",
    "wave": "V1",
    "control": "From folder…",
    "before": "Spaces · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · From folder…"
    }
  },
  {
    "id": "v1-015",
    "wave": "V1",
    "control": "New space",
    "before": "Spaces · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · New space"
    }
  },
  {
    "id": "v1-016",
    "wave": "V1",
    "control": "Mesa de trabajo →",
    "before": "Spaces · button",
    "now": "se quita (repetido)",
    "happened": "navegación",
    "reason": "se quita (repetido) · navegación"
  },
  {
    "id": "v1-017",
    "wave": "V1",
    "control": "Show or hide sub-spaces",
    "before": "Spaces · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · Show or hide sub-spaces"
    }
  },
  {
    "id": "v1-018",
    "wave": "V1",
    "control": "fila de espacio",
    "before": "Spaces · button",
    "now": "se queda",
    "happened": "lista de espacios",
    "anchor": {
      "kind": "spaces",
      "label": "lista de espacios · fila de espacio"
    }
  },
  {
    "id": "v1-019",
    "wave": "V1",
    "control": "Rows",
    "before": "Spaces · select",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Rows"
    }
  },
  {
    "id": "v1-020",
    "wave": "V1",
    "control": "Previous",
    "before": "Spaces · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Previous"
    }
  },
  {
    "id": "v1-021",
    "wave": "V1",
    "control": "Next",
    "before": "Spaces · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Next"
    }
  },
  {
    "id": "v1-022",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Files · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-023",
    "wave": "V1",
    "control": "Search files…",
    "before": "Files · input",
    "now": "pasa a Ctrl+K",
    "happened": "Ctrl+K › archivos (y Documentos del espacio)",
    "reason": "pasa a Ctrl+K · Ctrl+K › archivos (y Documentos del espacio)"
  },
  {
    "id": "v1-024",
    "wave": "V1",
    "control": "By session",
    "before": "Files · button",
    "now": "se integra",
    "happened": "página del espacio › Documentos (D7): ver por carpeta / por sesión",
    "reason": "se integra · página del espacio › Documentos (D7): ver por carpeta / por sesión"
  },
  {
    "id": "v1-025",
    "wave": "V1",
    "control": "By folder",
    "before": "Files · button",
    "now": "se integra",
    "happened": "página del espacio › Documentos (D7): ver por carpeta / por sesión",
    "reason": "se integra · página del espacio › Documentos (D7): ver por carpeta / por sesión"
  },
  {
    "id": "v1-026",
    "wave": "V1",
    "control": "fila de espacio",
    "before": "Files · button",
    "now": "se integra",
    "happened": "página del espacio › Documentos (D7)",
    "reason": "se integra · página del espacio › Documentos (D7)"
  },
  {
    "id": "v1-027",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Chat · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-028",
    "wave": "V1",
    "control": "Choose workspace",
    "before": "Chat · button",
    "now": "se queda",
    "happened": "Conversar (cabecera de la conversación)",
    "anchor": {
      "kind": "spaces",
      "label": "Conversar (cabecera de la conversación) · Choose workspace"
    }
  },
  {
    "id": "v1-029",
    "wave": "V1",
    "control": "Add files or run commands",
    "before": "Chat · button",
    "now": "se queda",
    "happened": "Conversar (cabecera de la conversación)",
    "anchor": {
      "kind": "spaces",
      "label": "Conversar (cabecera de la conversación) · Add files or run commands"
    }
  },
  {
    "id": "v1-030",
    "wave": "V1",
    "control": "Access mode, current: Full access",
    "before": "Chat · button",
    "now": "se queda",
    "happened": "Conversar (cabecera de la conversación)",
    "anchor": {
      "kind": "spaces",
      "label": "Conversar (cabecera de la conversación) · Access mode, current: Full access"
    }
  },
  {
    "id": "v1-031",
    "wave": "V1",
    "control": "Select model, current DeepSeek-V4.1-Flash, reasoning effort",
    "before": "Chat · button",
    "now": "se queda",
    "happened": "Conversar (cabecera de la conversación)",
    "anchor": {
      "kind": "spaces",
      "label": "Conversar (cabecera de la conversación) · Select model, current DeepSeek-V4.1-Flash, reasoning effort "
    }
  },
  {
    "id": "v1-032",
    "wave": "V1",
    "control": "Send message",
    "before": "Chat · button",
    "now": "se queda",
    "happened": "Conversar",
    "anchor": {
      "kind": "spaces",
      "label": "Conversar · Send message"
    }
  },
  {
    "id": "v1-033",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Routines · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-034",
    "wave": "V1",
    "control": "New routine",
    "before": "Routines · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · New routine"
    }
  },
  {
    "id": "v1-035",
    "wave": "V1",
    "control": "Rows",
    "before": "Routines · select",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Rows"
    }
  },
  {
    "id": "v1-036",
    "wave": "V1",
    "control": "Previous",
    "before": "Routines · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Previous"
    }
  },
  {
    "id": "v1-037",
    "wave": "V1",
    "control": "Next",
    "before": "Routines · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Next"
    }
  },
  {
    "id": "v1-038",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Workflows · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-039",
    "wave": "V1",
    "control": "Flow name",
    "before": "Workflows · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Flow name"
    }
  },
  {
    "id": "v1-040",
    "wave": "V1",
    "control": "Space",
    "before": "Workflows · select",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Space"
    }
  },
  {
    "id": "v1-041",
    "wave": "V1",
    "control": "New flow",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · New flow"
    }
  },
  {
    "id": "v1-042",
    "wave": "V1",
    "control": "Templates",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Templates"
    }
  },
  {
    "id": "v1-043",
    "wave": "V1",
    "control": "fila de flujo",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · fila de flujo"
    }
  },
  {
    "id": "v1-044",
    "wave": "V1",
    "control": "Activate",
    "before": "Workflows · button",
    "now": "se queda (y Pausar también desde la tarea)",
    "happened": "página de la rutina",
    "anchor": {
      "kind": "spaces",
      "label": "página de la rutina · Activate"
    }
  },
  {
    "id": "v1-045",
    "wave": "V1",
    "control": "Pause",
    "before": "Workflows · button",
    "now": "se queda (y Pausar también desde la tarea)",
    "happened": "página de la rutina",
    "anchor": {
      "kind": "spaces",
      "label": "página de la rutina · Pause"
    }
  },
  {
    "id": "v1-046",
    "wave": "V1",
    "control": "Delete",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Delete"
    }
  },
  {
    "id": "v1-047",
    "wave": "V1",
    "control": "Make private",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Make private"
    }
  },
  {
    "id": "v1-048",
    "wave": "V1",
    "control": "Add node",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Add node"
    }
  },
  {
    "id": "v1-049",
    "wave": "V1",
    "control": "Logs",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Logs"
    }
  },
  {
    "id": "v1-050",
    "wave": "V1",
    "control": "Versions",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Versions"
    }
  },
  {
    "id": "v1-051",
    "wave": "V1",
    "control": "Share",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Share"
    }
  },
  {
    "id": "v1-052",
    "wave": "V1",
    "control": "Export JSON",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Exportar",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Exportar · Export JSON"
    }
  },
  {
    "id": "v1-053",
    "wave": "V1",
    "control": "Export Archify",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Exportar",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Exportar · Export Archify"
    }
  },
  {
    "id": "v1-054",
    "wave": "V1",
    "control": "Max concurrency",
    "before": "Workflows · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Max concurrency"
    }
  },
  {
    "id": "v1-055",
    "wave": "V1",
    "control": "Save concurrency",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Save concurrency"
    }
  },
  {
    "id": "v1-056",
    "wave": "V1",
    "control": "Edit node",
    "before": "Workflows · g:button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Edit node"
    }
  },
  {
    "id": "v1-057",
    "wave": "V1",
    "control": "Zoom out",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Zoom out"
    }
  },
  {
    "id": "v1-058",
    "wave": "V1",
    "control": "Zoom in",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Zoom in"
    }
  },
  {
    "id": "v1-059",
    "wave": "V1",
    "control": "Reset",
    "before": "Workflows · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Rutinas y workflows",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Rutinas y workflows · Reset"
    }
  },
  {
    "id": "v1-060",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Memory · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-061",
    "wave": "V1",
    "control": "Space",
    "before": "Memory · select",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Space"
    }
  },
  {
    "id": "v1-062",
    "wave": "V1",
    "control": "Write what the agent must remember",
    "before": "Memory · input",
    "now": "se integra",
    "happened": "menú ⋯ «Recordar como regla» + Configurar",
    "reason": "se integra · menú ⋯ «Recordar como regla» + Configurar"
  },
  {
    "id": "v1-063",
    "wave": "V1",
    "control": "Remember",
    "before": "Memory · button",
    "now": "se integra",
    "happened": "menú ⋯ «Recordar como regla» + Configurar",
    "reason": "se integra · menú ⋯ «Recordar como regla» + Configurar"
  },
  {
    "id": "v1-064",
    "wave": "V1",
    "control": "Rows",
    "before": "Memory · select",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Rows"
    }
  },
  {
    "id": "v1-065",
    "wave": "V1",
    "control": "Previous",
    "before": "Memory · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Previous"
    }
  },
  {
    "id": "v1-066",
    "wave": "V1",
    "control": "Next",
    "before": "Memory · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Next"
    }
  },
  {
    "id": "v1-067",
    "wave": "V1",
    "control": "Filter by space",
    "before": "Memory · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Filter by space"
    }
  },
  {
    "id": "v1-068",
    "wave": "V1",
    "control": "Filter by agent",
    "before": "Memory · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Filter by agent"
    }
  },
  {
    "id": "v1-069",
    "wave": "V1",
    "control": "Filter by task",
    "before": "Memory · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Filter by task"
    }
  },
  {
    "id": "v1-070",
    "wave": "V1",
    "control": "Filter",
    "before": "Memory · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Filter"
    }
  },
  {
    "id": "v1-071",
    "wave": "V1",
    "control": "New teaching or correction",
    "before": "Memory · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · New teaching or correction"
    }
  },
  {
    "id": "v1-072",
    "wave": "V1",
    "control": "Space Agent Skill Global",
    "before": "Memory · select",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Space Agent Skill Global"
    }
  },
  {
    "id": "v1-073",
    "wave": "V1",
    "control": "Task type (optional)",
    "before": "Memory · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Task type (optional)"
    }
  },
  {
    "id": "v1-074",
    "wave": "V1",
    "control": "Record",
    "before": "Memory · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Record"
    }
  },
  {
    "id": "v1-075",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Context · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-076",
    "wave": "V1",
    "control": "Space",
    "before": "Context · select",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Space"
    }
  },
  {
    "id": "v1-077",
    "wave": "V1",
    "control": "New title",
    "before": "Context · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · New title"
    }
  },
  {
    "id": "v1-078",
    "wave": "V1",
    "control": "Content",
    "before": "Context · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Content"
    }
  },
  {
    "id": "v1-079",
    "wave": "V1",
    "control": "Create",
    "before": "Context · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Create"
    }
  },
  {
    "id": "v1-080",
    "wave": "V1",
    "control": "Export",
    "before": "Context · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Lo que sabe el espacio",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Lo que sabe el espacio · Export"
    }
  },
  {
    "id": "v1-081",
    "wave": "V1",
    "control": "Rows",
    "before": "Context · select",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Rows"
    }
  },
  {
    "id": "v1-082",
    "wave": "V1",
    "control": "Previous",
    "before": "Context · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Previous"
    }
  },
  {
    "id": "v1-083",
    "wave": "V1",
    "control": "Next",
    "before": "Context · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Next"
    }
  },
  {
    "id": "v1-084",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Approvals · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-085",
    "wave": "V1",
    "control": "Sync",
    "before": "Approvals · button",
    "now": "se oculta con un solo usuario (E1)",
    "happened": "Configurar",
    "reason": "se oculta con un solo usuario (E1) · Configurar"
  },
  {
    "id": "v1-086",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Agents & Skills · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-087",
    "wave": "V1",
    "control": "Agents",
    "before": "Agents & Skills · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Agentes y skills",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Agentes y skills · Agents"
    }
  },
  {
    "id": "v1-088",
    "wave": "V1",
    "control": "Skills",
    "before": "Agents & Skills · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Agentes y skills",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Agentes y skills · Skills"
    }
  },
  {
    "id": "v1-089",
    "wave": "V1",
    "control": "Search",
    "before": "Agents & Skills · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Agentes y skills",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Agentes y skills · Search"
    }
  },
  {
    "id": "v1-090",
    "wave": "V1",
    "control": "New agent",
    "before": "Agents & Skills · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Agentes y skills",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Agentes y skills · New agent"
    }
  },
  {
    "id": "v1-091",
    "wave": "V1",
    "control": "Rows",
    "before": "Agents & Skills · select",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Rows"
    }
  },
  {
    "id": "v1-092",
    "wave": "V1",
    "control": "Previous",
    "before": "Agents & Skills · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Previous"
    }
  },
  {
    "id": "v1-093",
    "wave": "V1",
    "control": "Next",
    "before": "Agents & Skills · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Next"
    }
  },
  {
    "id": "v1-094",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Connections · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-095",
    "wave": "V1",
    "control": "＋ New connection",
    "before": "Connections · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Conexiones",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · ＋ New connection"
    }
  },
  {
    "id": "v1-096",
    "wave": "V1",
    "control": "Rows",
    "before": "Connections · select",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Rows"
    }
  },
  {
    "id": "v1-097",
    "wave": "V1",
    "control": "Previous",
    "before": "Connections · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Previous"
    }
  },
  {
    "id": "v1-098",
    "wave": "V1",
    "control": "Next",
    "before": "Connections · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Next"
    }
  },
  {
    "id": "v1-099",
    "wave": "V1",
    "control": "Connections · input sin etiqueta",
    "before": "Connections · input",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Conexiones · 2 campos sin etiqueta (función por identificar en el prototipo)",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · 2 campos sin etiqueta (función por identificar en el prototipo) · (sin etiqueta)"
    }
  },
  {
    "id": "v1-100",
    "wave": "V1",
    "control": "Connect MWT.ONE",
    "before": "Connections · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Conexiones",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · Connect MWT.ONE"
    }
  },
  {
    "id": "v1-101",
    "wave": "V1",
    "control": "Disconnect",
    "before": "Connections · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Conexiones",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · Disconnect"
    }
  },
  {
    "id": "v1-102",
    "wave": "V1",
    "control": "Who it is for (e.g. Claude)",
    "before": "Connections · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Conexiones",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · Who it is for (e.g. Claude)"
    }
  },
  {
    "id": "v1-103",
    "wave": "V1",
    "control": "Create token",
    "before": "Connections · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Conexiones",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · Create token"
    }
  },
  {
    "id": "v1-104",
    "wave": "V1",
    "control": "Space id",
    "before": "Connections · input",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Conexiones",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · Space id"
    }
  },
  {
    "id": "v1-105",
    "wave": "V1",
    "control": "on",
    "before": "Connections · input",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Espacios › Permisos (las casillas que sean permisos; 119 «on» en toda la pantalla, atribución por verificar)",
    "anchor": {
      "kind": "permissions",
      "label": "Configurar › Espacios › Permisos (las casillas que sean permisos; 119 «on» en toda la pantalla, atribución por verificar) · on"
    }
  },
  {
    "id": "v1-106",
    "wave": "V1",
    "control": "Revoke",
    "before": "Connections · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09)",
    "anchor": {
      "kind": "permissions",
      "label": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09) · Revoke"
    }
  },
  {
    "id": "v1-107",
    "wave": "V1",
    "control": "Test SICOP",
    "before": "Connections · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Conexiones",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · Test SICOP"
    }
  },
  {
    "id": "v1-108",
    "wave": "V1",
    "control": "Action (e.g. mwt or documents.send)",
    "before": "Connections · input",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09)",
    "anchor": {
      "kind": "permissions",
      "label": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09) · Action (e.g. mwt or documents.send)"
    }
  },
  {
    "id": "v1-109",
    "wave": "V1",
    "control": "Agent (optional)",
    "before": "Connections · input",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09)",
    "anchor": {
      "kind": "permissions",
      "label": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09) · Agent (optional)"
    }
  },
  {
    "id": "v1-110",
    "wave": "V1",
    "control": "Context (optional, e.g. the routine id)",
    "before": "Connections · input",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09)",
    "anchor": {
      "kind": "permissions",
      "label": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09) · Context (optional, e.g. the routine id)"
    }
  },
  {
    "id": "v1-111",
    "wave": "V1",
    "control": "Note (optional)",
    "before": "Connections · input",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09)",
    "anchor": {
      "kind": "permissions",
      "label": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09) · Note (optional)"
    }
  },
  {
    "id": "v1-112",
    "wave": "V1",
    "control": "Expires (ISO-8601, optional)",
    "before": "Connections · input",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09)",
    "anchor": {
      "kind": "permissions",
      "label": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09) · Expires (ISO-8601, optional)"
    }
  },
  {
    "id": "v1-113",
    "wave": "V1",
    "control": "Grant",
    "before": "Connections · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09)",
    "anchor": {
      "kind": "permissions",
      "label": "Configurar › Espacios › Permisos (dueño único; enlace desde la sección Permisos de P09) · Grant"
    }
  },
  {
    "id": "v1-114",
    "wave": "V1",
    "control": "Backup note (optional)",
    "before": "Connections · input",
    "now": "pasa a Configurar (E13)",
    "happened": "Configurar › Respaldos",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Respaldos · Backup note (optional)"
    }
  },
  {
    "id": "v1-115",
    "wave": "V1",
    "control": "Create backup",
    "before": "Connections · button",
    "now": "pasa a Configurar (E13)",
    "happened": "Configurar › Respaldos",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Respaldos · Create backup"
    }
  },
  {
    "id": "v1-116",
    "wave": "V1",
    "control": "Verify integrity",
    "before": "Connections · button",
    "now": "pasa a Configurar (E13)",
    "happened": "Configurar › Respaldos",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Respaldos · Verify integrity"
    }
  },
  {
    "id": "v1-117",
    "wave": "V1",
    "control": "Preview restore",
    "before": "Connections · button",
    "now": "pasa a Configurar (E13)",
    "happened": "Configurar › Respaldos",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Respaldos · Preview restore"
    }
  },
  {
    "id": "v1-118",
    "wave": "V1",
    "control": "Restore",
    "before": "Connections · button",
    "now": "pasa a Configurar (E13)",
    "happened": "Configurar › Respaldos",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Respaldos · Restore"
    }
  },
  {
    "id": "v1-119",
    "wave": "V1",
    "control": "Delete",
    "before": "Connections · button",
    "now": "pasa a Configurar (F1/F6)",
    "happened": "Configurar › Conexiones",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · Delete"
    }
  },
  {
    "id": "v1-120",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Email · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-121",
    "wave": "V1",
    "control": "Search the mailbox",
    "before": "Email · input",
    "now": "se queda",
    "happened": "visible",
    "anchor": {
      "kind": "spaces",
      "label": "visible · Search the mailbox"
    }
  },
  {
    "id": "v1-122",
    "wave": "V1",
    "control": "Change look",
    "before": "Email · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Correo",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Correo · Change look"
    }
  },
  {
    "id": "v1-123",
    "wave": "V1",
    "control": "Signature",
    "before": "Email · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Correo",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Correo · Signature"
    }
  },
  {
    "id": "v1-124",
    "wave": "V1",
    "control": "New email",
    "before": "Email · button",
    "now": "se queda",
    "happened": "visible",
    "anchor": {
      "kind": "spaces",
      "label": "visible · New email"
    }
  },
  {
    "id": "v1-125",
    "wave": "V1",
    "control": "fila de correo (abrir)",
    "before": "Email · button",
    "now": "se queda",
    "happened": "lista del correo",
    "anchor": {
      "kind": "spaces",
      "label": "lista del correo · fila de correo (abrir)"
    }
  },
  {
    "id": "v1-126",
    "wave": "V1",
    "control": "Mark as read (por fila de correo)",
    "before": "Email · button",
    "now": "pasa al menú",
    "happened": "menú de la fila → Marcar leído/no leído (escribe en el servidor; D6)",
    "reason": "pasa al menú · menú de la fila → Marcar leído/no leído (escribe en el servidor; D6)"
  },
  {
    "id": "v1-127",
    "wave": "V1",
    "control": "Trash (por fila de correo)",
    "before": "Email · button",
    "now": "pasa al menú",
    "happened": "menú de la fila → Papelera (escribe en el servidor; D6; se restaura desde Papelera)",
    "reason": "pasa al menú · menú de la fila → Papelera (escribe en el servidor; D6; se restaura desde Papelera)"
  },
  {
    "id": "v1-128",
    "wave": "V1",
    "control": "Previous",
    "before": "Email · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Previous"
    }
  },
  {
    "id": "v1-129",
    "wave": "V1",
    "control": "Next",
    "before": "Email · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Next"
    }
  },
  {
    "id": "v1-130",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Espacio · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-131",
    "wave": "V1",
    "control": "← Back to Spaces",
    "before": "Espacio · button",
    "now": "se quita (la lista de espacios está en la barra)",
    "happened": "navegación",
    "reason": "se quita (la lista de espacios está en la barra) · navegación"
  },
  {
    "id": "v1-132",
    "wave": "V1",
    "control": "New conversation in this space",
    "before": "Espacio · button",
    "now": "se une (F3)",
    "happened": "«Conversar» del encabezado",
    "reason": "se une (F3) · «Conversar» del encabezado"
  },
  {
    "id": "v1-133",
    "wave": "V1",
    "control": "Space chat",
    "before": "Espacio · button",
    "now": "se une (F3)",
    "happened": "«Conversar» del encabezado",
    "reason": "se une (F3) · «Conversar» del encabezado"
  },
  {
    "id": "v1-134",
    "wave": "V1",
    "control": "Abrir la Mesa",
    "before": "Espacio · button",
    "now": "se une (E5)",
    "happened": "Mesa filtrada por espacio",
    "reason": "se une (E5) · Mesa filtrada por espacio"
  },
  {
    "id": "v1-135",
    "wave": "V1",
    "control": "Open the Mesa",
    "before": "Espacio · button",
    "now": "se quita (repetido, E5)",
    "happened": "Mesa filtrada por espacio",
    "reason": "se quita (repetido, E5) · Mesa filtrada por espacio"
  },
  {
    "id": "v1-136",
    "wave": "V1",
    "control": "Configure a routine",
    "before": "Espacio · button",
    "now": "se une (E5)",
    "happened": "sección Rutinas",
    "reason": "se une (E5) · sección Rutinas"
  },
  {
    "id": "v1-137",
    "wave": "V1",
    "control": "See permissions",
    "before": "Espacio · button",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios › Permisos",
    "anchor": {
      "kind": "permissions",
      "label": "Configurar › Espacios › Permisos · See permissions"
    }
  },
  {
    "id": "v1-138",
    "wave": "V1",
    "control": "Ver e iterar en el dibujo →",
    "before": "Espacio · button",
    "now": "se queda",
    "happened": "Dibujo del proceso",
    "anchor": {
      "kind": "spaces",
      "label": "Dibujo del proceso · Ver e iterar en el dibujo →"
    }
  },
  {
    "id": "v1-139",
    "wave": "V1",
    "control": "Configurar rutina",
    "before": "Espacio · button",
    "now": "se quita (repetido, E5)",
    "happened": "sección Rutinas",
    "reason": "se quita (repetido, E5) · sección Rutinas"
  },
  {
    "id": "v1-140",
    "wave": "V1",
    "control": "Pick an agent",
    "before": "Espacio · button",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · Pick an agent"
    }
  },
  {
    "id": "v1-141",
    "wave": "V1",
    "control": "See inbox (151)",
    "before": "Espacio · button",
    "now": "se une (F5)",
    "happened": "Correo filtrado por espacio",
    "reason": "se une (F5) · Correo filtrado por espacio"
  },
  {
    "id": "v1-142",
    "wave": "V1",
    "control": "Open Correo",
    "before": "Espacio · button",
    "now": "se quita (repetido, E5)",
    "happened": "Correo filtrado por espacio",
    "reason": "se quita (repetido, E5) · Correo filtrado por espacio"
  },
  {
    "id": "v1-143",
    "wave": "V1",
    "control": "fila de correo del espacio (abrir)",
    "before": "Espacio · button",
    "now": "se une (F5)",
    "happened": "Correo filtrado por espacio",
    "reason": "se une (F5) · Correo filtrado por espacio"
  },
  {
    "id": "v1-144",
    "wave": "V1",
    "control": "Iterate with AI (por elemento)",
    "before": "Espacio · button",
    "now": "se integra",
    "happened": "«Pedir cambios al agente» del elemento",
    "reason": "se integra · «Pedir cambios al agente» del elemento"
  },
  {
    "id": "v1-145",
    "wave": "V1",
    "control": "Previous",
    "before": "Espacio · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Previous"
    }
  },
  {
    "id": "v1-146",
    "wave": "V1",
    "control": "Next",
    "before": "Espacio · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Next"
    }
  },
  {
    "id": "v1-147",
    "wave": "V1",
    "control": "See all (9)",
    "before": "Espacio · button",
    "now": "se une (F5)",
    "happened": "Correo filtrado por espacio",
    "reason": "se une (F5) · Correo filtrado por espacio"
  },
  {
    "id": "v1-148",
    "wave": "V1",
    "control": "See in Correo",
    "before": "Espacio · button",
    "now": "se quita (repetido, E5)",
    "happened": "Correo filtrado por espacio",
    "reason": "se quita (repetido, E5) · Correo filtrado por espacio"
  },
  {
    "id": "v1-149",
    "wave": "V1",
    "control": "Search files…",
    "before": "Espacio · input",
    "now": "se queda",
    "happened": "página del espacio › Documentos (D7): buscar",
    "anchor": {
      "kind": "files",
      "label": "página del espacio › Documentos (D7): buscar · Search files…"
    }
  },
  {
    "id": "v1-150",
    "wave": "V1",
    "control": "archivo (abrir)",
    "before": "Espacio · button",
    "now": "se queda",
    "happened": "página del espacio › Documentos (novena sección, D7)",
    "anchor": {
      "kind": "files",
      "label": "página del espacio › Documentos (novena sección, D7) · archivo (abrir)"
    }
  },
  {
    "id": "v1-151",
    "wave": "V1",
    "control": "Open: (por archivo)",
    "before": "Espacio · button",
    "now": "se queda",
    "happened": "página del espacio › Documentos (novena sección, D7)",
    "anchor": {
      "kind": "files",
      "label": "página del espacio › Documentos (novena sección, D7) · Open: (por archivo)"
    }
  },
  {
    "id": "v1-152",
    "wave": "V1",
    "control": "Rename: (por archivo)",
    "before": "Espacio · button",
    "now": "pasa al menú",
    "happened": "Documentos › menú ⋯ del archivo (Renombrar, Mover, Archivar)",
    "anchor": {
      "kind": "files",
      "label": "Documentos › menú ⋯ del archivo (Renombrar, Mover, Archivar) · Rename: (por archivo)"
    }
  },
  {
    "id": "v1-153",
    "wave": "V1",
    "control": "Move: (por archivo)",
    "before": "Espacio · button",
    "now": "pasa al menú",
    "happened": "Documentos › menú ⋯ del archivo (Renombrar, Mover, Archivar)",
    "anchor": {
      "kind": "files",
      "label": "Documentos › menú ⋯ del archivo (Renombrar, Mover, Archivar) · Move: (por archivo)"
    }
  },
  {
    "id": "v1-154",
    "wave": "V1",
    "control": "Delete: (por archivo)",
    "before": "Espacio · button",
    "now": "pasa al menú",
    "happened": "Documentos › menú ⋯ del archivo (Renombrar, Mover, Archivar)",
    "anchor": {
      "kind": "files",
      "label": "Documentos › menú ⋯ del archivo (Renombrar, Mover, Archivar) · Delete: (por archivo)"
    }
  },
  {
    "id": "v1-155",
    "wave": "V1",
    "control": "Write something the agent must remember",
    "before": "Espacio · input",
    "now": "se integra",
    "happened": "menú ⋯ «Recordar como regla»",
    "reason": "se integra · menú ⋯ «Recordar como regla»"
  },
  {
    "id": "v1-156",
    "wave": "V1",
    "control": "Remember",
    "before": "Espacio · button",
    "now": "se integra",
    "happened": "menú ⋯ «Recordar como regla»",
    "reason": "se integra · menú ⋯ «Recordar como regla»"
  },
  {
    "id": "v1-157",
    "wave": "V1",
    "control": "View the full memory: (por recuerdo)",
    "before": "Espacio · button",
    "now": "se queda",
    "happened": "«Lo que aprendió» → detalle",
    "anchor": {
      "kind": "spaces",
      "label": "«Lo que aprendió» → detalle · View the full memory: (por recuerdo)"
    }
  },
  {
    "id": "v1-158",
    "wave": "V1",
    "control": "Delete: (por recuerdo)",
    "before": "Espacio · button",
    "now": "se queda",
    "happened": "«Lo que aprendió» → detalle",
    "anchor": {
      "kind": "spaces",
      "label": "«Lo que aprendió» → detalle · Delete: (por recuerdo)"
    }
  },
  {
    "id": "v1-159",
    "wave": "V1",
    "control": "Revisar propuestas",
    "before": "Espacio · button",
    "now": "se une",
    "happened": "Mesa filtrada por espacio",
    "reason": "se une · Mesa filtrada por espacio"
  },
  {
    "id": "v1-160",
    "wave": "V1",
    "control": "Search something written in a session",
    "before": "Espacio · input",
    "now": "pasa a Ctrl+K",
    "happened": "Ctrl+K › «frase dentro de sesiones del espacio»",
    "reason": "pasa a Ctrl+K · Ctrl+K › «frase dentro de sesiones del espacio»"
  },
  {
    "id": "v1-161",
    "wave": "V1",
    "control": "Search",
    "before": "Espacio · button",
    "now": "pasa a Ctrl+K",
    "happened": "Ctrl+K › «frase dentro de sesiones del espacio»",
    "reason": "pasa a Ctrl+K · Ctrl+K › «frase dentro de sesiones del espacio»"
  },
  {
    "id": "v1-162",
    "wave": "V1",
    "control": "Search a Space",
    "before": "Espacio · input",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios conectados",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios conectados · Search a Space"
    }
  },
  {
    "id": "v1-163",
    "wave": "V1",
    "control": "on",
    "before": "Espacio · input",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · on"
    }
  },
  {
    "id": "v1-164",
    "wave": "V1",
    "control": "New sub-space",
    "before": "Espacio · button",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · New sub-space"
    }
  },
  {
    "id": "v1-165",
    "wave": "V1",
    "control": "SICOP (nombre)",
    "before": "Espacio · input",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · SICOP (nombre)"
    }
  },
  {
    "id": "v1-166",
    "wave": "V1",
    "control": "Parent space",
    "before": "Espacio · select",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · Parent space"
    }
  },
  {
    "id": "v1-167",
    "wave": "V1",
    "control": "Responsible agent",
    "before": "Espacio · select",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · Responsible agent"
    }
  },
  {
    "id": "v1-168",
    "wave": "V1",
    "control": "Inherit from parent / Do not inherit",
    "before": "Espacio · select",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · Inherit from parent / Do not inherit"
    }
  },
  {
    "id": "v1-169",
    "wave": "V1",
    "control": "Directive",
    "before": "Espacio · textarea",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · Directive"
    }
  },
  {
    "id": "v1-170",
    "wave": "V1",
    "control": "Save",
    "before": "Espacio · button",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · Save"
    }
  },
  {
    "id": "v1-171",
    "wave": "V1",
    "control": "Delete",
    "before": "Espacio · button",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios (archivar)",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios (archivar) · Delete"
    }
  },
  {
    "id": "v1-172",
    "wave": "V1",
    "control": "Share",
    "before": "Espacio · button",
    "now": "se oculta con un solo usuario (E12)",
    "happened": "Configurar › Espacios",
    "reason": "se oculta con un solo usuario (E12) · Configurar › Espacios"
  },
  {
    "id": "v1-173",
    "wave": "V1",
    "control": "Show the left panel",
    "before": "Caso · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-174",
    "wave": "V1",
    "control": "Focus",
    "before": "Caso · button",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-175",
    "wave": "V1",
    "control": "Kanban",
    "before": "Caso · button",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-176",
    "wave": "V1",
    "control": "List",
    "before": "Caso · button",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-177",
    "wave": "V1",
    "control": "New task",
    "before": "Caso · button",
    "now": "se queda",
    "happened": "visible en la Mesa",
    "anchor": {
      "kind": "board",
      "label": "visible en la Mesa · New task"
    }
  },
  {
    "id": "v1-178",
    "wave": "V1",
    "control": "Space",
    "before": "Caso · select",
    "now": "se une / se integra",
    "happened": "dos controles: filtro → Vista y filtro; espacio de la tarea → ⋯ «Mover de espacio»",
    "reason": "se une / se integra · dos controles: filtro → Vista y filtro; espacio de la tarea → ⋯ «Mover de espacio»"
  },
  {
    "id": "v1-179",
    "wave": "V1",
    "control": "Account",
    "before": "Caso · select",
    "now": "se une (F2)",
    "happened": "Vista y filtro (1 control)",
    "reason": "se une (F2) · Vista y filtro (1 control)"
  },
  {
    "id": "v1-180",
    "wave": "V1",
    "control": "Priority",
    "before": "Caso · select",
    "now": "se une / se integra",
    "happened": "dos controles: filtro → Vista y filtro; prioridad de la tarea → ⋯ «Prioridad»",
    "reason": "se une / se integra · dos controles: filtro → Vista y filtro; prioridad de la tarea → ⋯ «Prioridad»"
  },
  {
    "id": "v1-181",
    "wave": "V1",
    "control": "Classify pending",
    "before": "Caso · button",
    "now": "se integra (aviso)",
    "happened": "aviso «N sin clasificar»",
    "reason": "se integra (aviso) · aviso «N sin clasificar»"
  },
  {
    "id": "v1-182",
    "wave": "V1",
    "control": "tarjeta de tarea (prioridad + título)",
    "before": "Caso · button",
    "now": "se queda",
    "happened": "lista de la Mesa",
    "anchor": {
      "kind": "board",
      "label": "lista de la Mesa · tarjeta de tarea (prioridad + título)"
    }
  },
  {
    "id": "v1-183",
    "wave": "V1",
    "control": "Show more · 2044",
    "before": "Caso · button",
    "now": "se queda",
    "happened": "paginación de la lista",
    "anchor": {
      "kind": "spaces",
      "label": "paginación de la lista · Show more · 2044"
    }
  },
  {
    "id": "v1-184",
    "wave": "V1",
    "control": "Agent",
    "before": "Caso · select",
    "now": "se integra",
    "happened": "encabezado del caso muestra el agente; ⋯ «Reasignar agente de esta tarea» → elegir (3); cambiar la definición del agente es otra cosa (F13/agente, página del agente)",
    "reason": "se integra · encabezado del caso muestra el agente; ⋯ «Reasignar agente de esta tarea» → elegir (3); cambiar la definición del agente es otra cosa (F13/agente, página del agente)"
  },
  {
    "id": "v1-185",
    "wave": "V1",
    "control": "on",
    "before": "Caso · input",
    "now": "se queda",
    "happened": "formulario de Nueva tarea",
    "anchor": {
      "kind": "spaces",
      "label": "formulario de Nueva tarea · on"
    }
  },
  {
    "id": "v1-186",
    "wave": "V1",
    "control": "Create task",
    "before": "Caso · button",
    "now": "se queda",
    "happened": "formulario de Nueva tarea",
    "anchor": {
      "kind": "spaces",
      "label": "formulario de Nueva tarea · Create task"
    }
  },
  {
    "id": "v1-187",
    "wave": "V1",
    "control": "③ Draft",
    "before": "Caso · textarea",
    "now": "se queda",
    "happened": "pieza principal P13 Z3",
    "anchor": {
      "kind": "spaces",
      "label": "pieza principal P13 Z3 · ③ Draft"
    }
  },
  {
    "id": "v1-188",
    "wave": "V1",
    "control": "Field instruction",
    "before": "Caso · button",
    "now": "se une con Editar",
    "happened": "«Editar» sobre la pieza",
    "reason": "se une con Editar · «Editar» sobre la pieza"
  },
  {
    "id": "v1-189",
    "wave": "V1",
    "control": "Approve",
    "before": "Caso · button",
    "now": "se queda",
    "happened": "barra de acción",
    "anchor": {
      "kind": "spaces",
      "label": "barra de acción · Approve"
    }
  },
  {
    "id": "v1-190",
    "wave": "V1",
    "control": "Save",
    "before": "Caso · button",
    "now": "pasa al menú",
    "happened": "menú ⋯ («Guardar sin aprobar»)",
    "reason": "pasa al menú · menú ⋯ («Guardar sin aprobar»)"
  },
  {
    "id": "v1-191",
    "wave": "V1",
    "control": "Iterate",
    "before": "Caso · button",
    "now": "se queda",
    "happened": "ventana flotante «Pedir cambios al agente»",
    "anchor": {
      "kind": "spaces",
      "label": "ventana flotante «Pedir cambios al agente» · Iterate"
    }
  },
  {
    "id": "v1-192",
    "wave": "V1",
    "control": "Skip",
    "before": "Caso · button",
    "now": "se queda",
    "happened": "barra de acción («Siguiente»)",
    "anchor": {
      "kind": "spaces",
      "label": "barra de acción («Siguiente») · Skip"
    }
  },
  {
    "id": "v1-193",
    "wave": "V1",
    "control": "Discard",
    "before": "Caso · button",
    "now": "se queda",
    "happened": "barra de acción",
    "anchor": {
      "kind": "spaces",
      "label": "barra de acción · Discard"
    }
  },
  {
    "id": "v1-194",
    "wave": "V1",
    "control": "FaberLoom — New session",
    "before": "Barra izquierda · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-195",
    "wave": "V1",
    "control": "Collapse",
    "before": "Barra izquierda · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-196",
    "wave": "V1",
    "control": "New session",
    "before": "Barra izquierda · button",
    "now": "se une (F3)",
    "happened": "«Conversar»",
    "reason": "se une (F3) · «Conversar»"
  },
  {
    "id": "v1-197",
    "wave": "V1",
    "control": "Work (desplegar)",
    "before": "Barra izquierda · button",
    "now": "se quita (grupos sin uso al unir modos)",
    "happened": "navegación",
    "reason": "se quita (grupos sin uso al unir modos) · navegación"
  },
  {
    "id": "v1-198",
    "wave": "V1",
    "control": "Chat",
    "before": "Barra izquierda · button",
    "now": "se quita (E7)",
    "happened": "«Conversar»",
    "reason": "se quita (E7) · «Conversar»"
  },
  {
    "id": "v1-199",
    "wave": "V1",
    "control": "Mesa de trabajo",
    "before": "Barra izquierda · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-200",
    "wave": "V1",
    "control": "Spaces",
    "before": "Barra izquierda · button",
    "now": "se quita (E2)",
    "happened": "lista de espacios",
    "reason": "se quita (E2) · lista de espacios"
  },
  {
    "id": "v1-201",
    "wave": "V1",
    "control": "Files",
    "before": "Barra izquierda · button",
    "now": "se integra",
    "happened": "Documentos del espacio y Ctrl+K",
    "reason": "se integra · Documentos del espacio y Ctrl+K"
  },
  {
    "id": "v1-202",
    "wave": "V1",
    "control": "Tools (desplegar)",
    "before": "Barra izquierda · button",
    "now": "se quita (grupos sin uso al unir modos)",
    "happened": "navegación",
    "reason": "se quita (grupos sin uso al unir modos) · navegación"
  },
  {
    "id": "v1-203",
    "wave": "V1",
    "control": "Routines",
    "before": "Barra izquierda · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar",
    "anchor": {
      "kind": "settings",
      "label": "Configurar · Routines"
    }
  },
  {
    "id": "v1-204",
    "wave": "V1",
    "control": "Workflows",
    "before": "Barra izquierda · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar",
    "anchor": {
      "kind": "settings",
      "label": "Configurar · Workflows"
    }
  },
  {
    "id": "v1-205",
    "wave": "V1",
    "control": "Memory",
    "before": "Barra izquierda · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar",
    "anchor": {
      "kind": "settings",
      "label": "Configurar · Memory"
    }
  },
  {
    "id": "v1-206",
    "wave": "V1",
    "control": "Context",
    "before": "Barra izquierda · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar",
    "anchor": {
      "kind": "settings",
      "label": "Configurar · Context"
    }
  },
  {
    "id": "v1-207",
    "wave": "V1",
    "control": "Approvals",
    "before": "Barra izquierda · button",
    "now": "se oculta con un solo usuario (E1)",
    "happened": "Configurar",
    "reason": "se oculta con un solo usuario (E1) · Configurar"
  },
  {
    "id": "v1-208",
    "wave": "V1",
    "control": "Agents & Skills",
    "before": "Barra izquierda · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar",
    "anchor": {
      "kind": "settings",
      "label": "Configurar · Agents & Skills"
    }
  },
  {
    "id": "v1-209",
    "wave": "V1",
    "control": "Connections",
    "before": "Barra izquierda · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar",
    "anchor": {
      "kind": "settings",
      "label": "Configurar · Connections"
    }
  },
  {
    "id": "v1-210",
    "wave": "V1",
    "control": "Emails (desplegar)",
    "before": "Barra izquierda · button",
    "now": "se quita (grupos sin uso al unir modos)",
    "happened": "navegación",
    "reason": "se quita (grupos sin uso al unir modos) · navegación"
  },
  {
    "id": "v1-211",
    "wave": "V1",
    "control": "Email",
    "before": "Barra izquierda · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-212",
    "wave": "V1",
    "control": "Search sessions",
    "before": "Barra izquierda · button",
    "now": "pasa a Ctrl+K",
    "happened": "Ctrl+K",
    "reason": "pasa a Ctrl+K · Ctrl+K"
  },
  {
    "id": "v1-213",
    "wave": "V1",
    "control": "Search sessions...",
    "before": "Barra izquierda · input",
    "now": "pasa a Ctrl+K",
    "happened": "Ctrl+K",
    "reason": "pasa a Ctrl+K · Ctrl+K"
  },
  {
    "id": "v1-214",
    "wave": "V1",
    "control": "View options",
    "before": "Barra izquierda · button",
    "now": "se queda",
    "happened": "navegación",
    "reason": "se queda · navegación"
  },
  {
    "id": "v1-215",
    "wave": "V1",
    "control": "Add workspace",
    "before": "Barra izquierda · button",
    "now": "pasa a Configurar",
    "happened": "Configurar › Espacios",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Espacios · Add workspace"
    }
  },
  {
    "id": "v1-216",
    "wave": "V1",
    "control": "espacio",
    "before": "Barra izquierda · treeitem",
    "now": "se queda",
    "happened": "lista de espacios",
    "anchor": {
      "kind": "spaces",
      "label": "lista de espacios · espacio"
    }
  },
  {
    "id": "v1-217",
    "wave": "V1",
    "control": "Workspace actions (por espacio)",
    "before": "Barra izquierda · button",
    "now": "se queda",
    "happened": "menú ⋯ del espacio",
    "reason": "se queda · menú ⋯ del espacio"
  },
  {
    "id": "v1-218",
    "wave": "V1",
    "control": "New session in (por espacio)",
    "before": "Barra izquierda · button",
    "now": "pasa al menú",
    "happened": "menú ⋯ del espacio («Conversar aquí»)",
    "reason": "pasa al menú · menú ⋯ del espacio («Conversar aquí»)"
  },
  {
    "id": "v1-219",
    "wave": "V1",
    "control": "sesión",
    "before": "Barra izquierda · treeitem",
    "now": "pasa a Ctrl+K",
    "happened": "Ctrl+K (sesiones)",
    "reason": "pasa a Ctrl+K · Ctrl+K (sesiones)"
  },
  {
    "id": "v1-220",
    "wave": "V1",
    "control": "Session actions (por sesión)",
    "before": "Barra izquierda · button",
    "now": "pasa a Ctrl+K",
    "happened": "Ctrl+K (sesiones)",
    "reason": "pasa a Ctrl+K · Ctrl+K (sesiones)"
  },
  {
    "id": "v1-221",
    "wave": "V1",
    "control": "Sign out",
    "before": "Barra izquierda · button",
    "now": "se queda",
    "happened": "navegación › menú de la cuenta (Salir)",
    "reason": "se queda · navegación › menú de la cuenta (Salir)"
  },
  {
    "id": "v1-222",
    "wave": "V1",
    "control": "Settings",
    "before": "Barra izquierda · button",
    "now": "se une (F1)",
    "happened": "«Configurar» (entrada única)",
    "reason": "se une (F1) · «Configurar» (entrada única)"
  },
  {
    "id": "v1-223",
    "wave": "V1",
    "control": "General",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › General",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › General · General"
    }
  },
  {
    "id": "v1-224",
    "wave": "V1",
    "control": "Models",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Modelos y costos",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Modelos y costos · Models"
    }
  },
  {
    "id": "v1-225",
    "wave": "V1",
    "control": "Plugins",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Modelos y costos",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Modelos y costos · Plugins"
    }
  },
  {
    "id": "v1-226",
    "wave": "V1",
    "control": "Agent presets",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Agentes y skills",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Agentes y skills · Agent presets"
    }
  },
  {
    "id": "v1-227",
    "wave": "V1",
    "control": "Language",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › General",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › General · Language"
    }
  },
  {
    "id": "v1-228",
    "wave": "V1",
    "control": "MCP servers",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Conexiones",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Conexiones · MCP servers"
    }
  },
  {
    "id": "v1-229",
    "wave": "V1",
    "control": "Close",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › General",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › General · Close"
    }
  },
  {
    "id": "v1-230",
    "wave": "V1",
    "control": "Permission: Full access",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › General",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › General · Permission: Full access"
    }
  },
  {
    "id": "v1-231",
    "wave": "V1",
    "control": "Tema Faber Warm",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Apariencia y lectura",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Apariencia y lectura · Tema Faber Warm"
    }
  },
  {
    "id": "v1-232",
    "wave": "V1",
    "control": "Tema Slate",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Apariencia y lectura",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Apariencia y lectura · Tema Slate"
    }
  },
  {
    "id": "v1-233",
    "wave": "V1",
    "control": "Tema Ink",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Apariencia y lectura",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Apariencia y lectura · Tema Ink"
    }
  },
  {
    "id": "v1-234",
    "wave": "V1",
    "control": "Tema Paper",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Apariencia y lectura",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Apariencia y lectura · Tema Paper"
    }
  },
  {
    "id": "v1-235",
    "wave": "V1",
    "control": "Tema Bond",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Apariencia y lectura",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Apariencia y lectura · Tema Bond"
    }
  },
  {
    "id": "v1-236",
    "wave": "V1",
    "control": "Increase font size",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Apariencia y lectura",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Apariencia y lectura · Increase font size"
    }
  },
  {
    "id": "v1-237",
    "wave": "V1",
    "control": "Decrease font size",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › Apariencia y lectura",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › Apariencia y lectura · Decrease font size"
    }
  },
  {
    "id": "v1-238",
    "wave": "V1",
    "control": "Conversation display: Compact",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › General",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › General · Conversation display: Compact"
    }
  },
  {
    "id": "v1-239",
    "wave": "V1",
    "control": "Send behavior while busy: Queue",
    "before": "Settings · button",
    "now": "pasa a Configurar (F1)",
    "happened": "Configurar › General",
    "anchor": {
      "kind": "settings",
      "label": "Configurar › General · Send behavior while busy: Queue"
    }
  }
]
