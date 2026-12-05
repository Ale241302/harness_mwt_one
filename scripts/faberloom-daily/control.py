#!/usr/bin/env python3
"""Control de integridad del inventario de E1 (CA-01, CA-02, CA-08).

El control vive en este repositorio porque `05_capas_v3/control.py` está fuera de
él. Lee el registro v2.2, su digest declarado, la lista de dueños y el inventario
de aplicabilidad, y falla con un código por cada defecto:

- CA-01: el registro cambió sin que su digest declarado cambie con él.
- CA-02: un requisito no tiene destino válido (prueba vacía, inexistente o que no
  es un archivo; evidencia que no existe en disco cuando está demostrado; o
  control negativo vacío). Una fila no comprobada puede declarar el hueco
  explícito «sin prueba en E<n>» en lugar de una ruta.
- CA-08: una excepción heredada; un requisito no comprobado que no aparece en el
  inventario de aplicabilidad, o un `no-aplicable` declarado.

Uso: `python scripts/faberloom-daily/control.py [--root <ruta>] [--json]`.
Sale con 0 solo si no hay defectos.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path

ESTADOS = ("demostrada", "refutada", "no-comprobada", "no-aplicable")
INVENTARIO = "docs/scratch/faberloom-daily-work/evidence/W1/a21-aplicabilidad.md"
REGISTRO = "scripts/faberloom-daily/requirements.v22.json"
DIGEST = "scripts/faberloom-daily/requirements.v22.digest"
DUENOS = "scripts/faberloom-daily/owners.json"
INVENTARIO_E2 = "docs/scratch/faberloom-daily-work/evidence/W2/aplicabilidad.md"
REGISTRO_E2 = "scripts/faberloom-daily/requirements.e2.json"
DIGEST_E2 = "scripts/faberloom-daily/requirements.e2.digest"


@dataclass(frozen=True)
class Defecto:
    """Un defecto del inventario, con su código CA estable."""

    codigo: str
    detalle: str


def digest_de(ruta: Path) -> str:
    """Digest canónico del registro: JSON con claves ordenadas."""
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    canonico = json.dumps(datos, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonico.encode("utf-8")).hexdigest()


def ids_del_inventario(texto: str) -> set[str]:
    """IDs que el inventario de aplicabilidad nombra en sus filas."""
    encontrados: set[str] = set()
    for linea in texto.splitlines():
        if not linea.startswith("|"):
            continue
        for celda in linea.split("|")[1:-1]:
            for candidato in re.findall(r"\b(?:CA-\d{2}(?: C-\d)?|B\d|[AMTQ]\d{2}|N-?\d{1,2}|F\d{2}(?:/[a-z-]+)?)\b", celda):
                encontrados.add(candidato)
    return encontrados


def revisar(
    raiz: Path,
    registro_rel: str = REGISTRO,
    digest_rel: str = DIGEST,
    inventario_rel: str = INVENTARIO,
) -> list[Defecto]:
    """Evalúa CA-01, CA-02 y CA-08 sobre el árbol y el registro dados."""
    defectos: list[Defecto] = []
    registro = raiz / registro_rel
    digest = raiz / digest_rel
    inventario = raiz / inventario_rel
    duenos = raiz / DUENOS

    for obligatorio in (registro, digest, inventario, duenos):
        if not obligatorio.exists():
            defectos.append(Defecto("CA-01", f"falta {obligatorio.relative_to(raiz)}"))
    if defectos:
        return defectos

    declarado = digest.read_text(encoding="utf-8").strip().split()[0]
    calculado = digest_de(registro)
    if declarado != calculado:
        defectos.append(Defecto("CA-01", f"el registro cambió sin actualizar el digest: {calculado} != {declarado}"))

    datos = json.loads(registro.read_text(encoding="utf-8"))
    conocidos = set(json.loads(duenos.read_text(encoding="utf-8"))["agents"])
    nombrados = ids_del_inventario(inventario.read_text(encoding="utf-8"))

    for requisito in datos["requirements"]:
        rid = requisito["id"]
        estado = requisito.get("estado")
        if estado not in ESTADOS:
            defectos.append(Defecto("CA-02", f"{rid}: estado desconocido {estado!r}"))
            continue
        if not requisito.get("propietario") or requisito["propietario"] not in conocidos:
            defectos.append(Defecto("CA-02", f"{rid}: sin dueño registrado"))
        if not (requisito.get("negativo") or "").strip():
            defectos.append(Defecto("CA-02", f"{rid}: sin control negativo"))

        if estado == "demostrada":
            prueba = raiz / requisito.get("prueba", "")
            evidencia = raiz / (requisito.get("evidencia", "").split("#", 1)[0])
            if not requisito.get("prueba") or not prueba.exists():
                defectos.append(Defecto("CA-02", f"{rid}: la prueba declarada no existe"))
            if not requisito.get("evidencia") or not evidencia.exists():
                defectos.append(Defecto("CA-02", f"{rid}: demostrada sin evidencia en disco"))
        elif estado == "no-comprobada":
            if rid not in nombrados:
                defectos.append(Defecto("CA-08", f"{rid}: excepción heredada, no figura en el inventario de aplicabilidad"))
            # A row that names a test path must name a file that exists. The only
            # accepted alternative is the explicit placeholder, so a promise can
            # never pass as a proof.
            prueba = requisito.get("prueba", "").strip()
            placeholder = prueba.startswith("sin prueba en ")
            if not placeholder and (not prueba or not (raiz / prueba).is_file()):
                defectos.append(Defecto("CA-02", f"{rid}: la prueba declarada no existe"))
        elif estado == "no-aplicable":
            defectos.append(Defecto("CA-08", f"{rid}: no-aplicable declarado sin las cuatro piezas"))

    return defectos


def main(argv: list[str] | None = None) -> int:
    """Ejecuta el control y devuelve el código de salida."""
    parser = argparse.ArgumentParser(description="Control de integridad del inventario de E1 o E2.")
    parser.add_argument("--root", default=".", help="raíz del repositorio")
    parser.add_argument("--registro", default=REGISTRO, help="registro v2.2 a validar")
    parser.add_argument("--digest", default=DIGEST, help="digest declarado del registro")
    parser.add_argument("--inventario", default=INVENTARIO, help="inventario de aplicabilidad")
    parser.add_argument("--json", action="store_true", help="imprime el resultado como JSON")
    args = parser.parse_args(argv)

    defectos = revisar(Path(args.root).resolve(), args.registro, args.digest, args.inventario)
    if args.json:
        print(json.dumps([{"codigo": d.codigo, "detalle": d.detalle} for d in defectos], ensure_ascii=False, indent=2))
    elif defectos:
        for defecto in defectos:
            print(f"{defecto.codigo}: {defecto.detalle}", file=sys.stderr)
    else:
        print("control: inventario íntegro (CA-01, CA-02, CA-08)")
    return 1 if defectos else 0


if __name__ == "__main__":
    raise SystemExit(main())
