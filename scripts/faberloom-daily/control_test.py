"""Pruebas del control CA-01/CA-02/CA-08 sobre fixtures temporales.

Cada negativo construye un árbol mínimo, aplica una mutación y exige que el
control la detecte con su código. El positivo deja el árbol íntegro y exige 0.
"""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import control


def escribir(raiz: Path, requisitos: list[dict], inventario: str) -> None:
    """Escribe registro, dueños, inventario y digest coherentes."""
    registro = raiz / control.REGISTRO
    registro.parent.mkdir(parents=True, exist_ok=True)
    registro.write_text(json.dumps({"requirements": requisitos}, ensure_ascii=False), encoding="utf-8")
    (raiz / control.DUENOS).write_text(json.dumps({"agents": ["faberloom-qa"]}), encoding="utf-8")
    (raiz / control.INVENTARIO).parent.mkdir(parents=True, exist_ok=True)
    (raiz / control.INVENTARIO).write_text(inventario, encoding="utf-8")
    (raiz / control.DIGEST).write_text(control.digest_de(registro) + "\n", encoding="utf-8")


def requisito(rid: str = "A01", estado: str = "demostrada", prueba: str = "ok.spec.ts") -> dict:
    """Un requisito completo con destino que existe."""
    return {
        "id": rid,
        "estado": estado,
        "propietario": "faberloom-qa",
        "prueba": prueba,
        "negativo": "invertir la conducta falla",
        "evidencia": "ok.spec.ts",
    }


class ControlTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.raiz = Path(self._tmp.name)
        (self.raiz / "ok.spec.ts").write_text("", encoding="utf-8")

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def codigos(self, requisitos: list[dict], inventario: str = "| A01 | ok |\n") -> list[str]:
        escribir(self.raiz, requisitos, inventario)
        return [d.codigo for d in control.revisar(self.raiz)]

    def test_inventario_integro_pasa(self) -> None:
        self.assertEqual(self.codigos([requisito()]), [])

    def test_ca01_registro_alterado_sin_digest(self) -> None:
        escribir(self.raiz, [requisito()], "| A01 | ok |\n")
        registro = self.raiz / control.REGISTRO
        datos = json.loads(registro.read_text(encoding="utf-8"))
        datos["requirements"][0]["negativo"] = "otra cosa"
        registro.write_text(json.dumps(datos), encoding="utf-8")
        self.assertIn("CA-01", [d.codigo for d in control.revisar(self.raiz)])

    def test_ca02_demostrada_sin_prueba_en_disco(self) -> None:
        self.assertIn("CA-02", self.codigos([requisito(prueba="no-existe.spec.ts")]))

    def test_ca02_sin_control_negativo(self) -> None:
        roto = requisito()
        roto["negativo"] = " "
        self.assertIn("CA-02", self.codigos([roto]))

    def test_ca08_no_comprobada_sin_fila_en_inventario(self) -> None:
        self.assertIn("CA-08", self.codigos([requisito(rid="A02", estado="no-comprobada")], "| A01 | ok |\n"))

    def test_ca08_no_aplicable_declarado(self) -> None:
        self.assertIn("CA-08", self.codigos([requisito(estado="no-aplicable")]))

    def test_ca02_no_comprobada_con_prueba_inexistente(self) -> None:
        self.assertIn("CA-02", self.codigos(
            [requisito(rid="A02", estado="no-comprobada", prueba="no-existe.spec.ts")], "| A02 | x |\n",
        ))

    def test_ca02_no_comprobada_con_placeholder_pasa(self) -> None:
        self.assertEqual(self.codigos(
            [requisito(rid="A02", estado="no-comprobada", prueba="sin prueba en E3: se cierra en E5")], "| A02 | x |\n",
        ), [])

    def test_ca02_no_comprobada_con_prueba_vacia_falla(self) -> None:
        self.assertIn("CA-02", self.codigos(
            [requisito(rid="A02", estado="no-comprobada", prueba="")], "| A02 | x |\n",
        ))

    def test_ca02_no_comprobada_con_directorio_falla(self) -> None:
        (self.raiz / "carpeta").mkdir()
        self.assertIn("CA-02", self.codigos(
            [requisito(rid="A02", estado="no-comprobada", prueba="carpeta")], "| A02 | x |\n",
        ))

    def test_falta_el_registro(self) -> None:
        self.assertIn("CA-01", [d.codigo for d in control.revisar(self.raiz)])


if __name__ == "__main__":
    unittest.main()
