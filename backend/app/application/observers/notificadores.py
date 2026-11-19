from typing import List
from app.domain.interfaces.contratos import INotificadorObserver


class BitacoraConsolaObserver(INotificadorObserver):
    def __init__(self):
        self.historial: List[str] = []

    def notificar(self, evento: str, detalle: str) -> None:
        registro = f"[{evento}] {detalle}"
        self.historial.append(registro)
        print(registro)
