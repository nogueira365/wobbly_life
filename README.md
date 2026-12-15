# 🏝️ Wobbly Playground

Um jogo sandbox 3D no navegador inspirado em **Wobbly Life**, feito com **Three.js**, **Rapier3D (WASM)**, **TypeScript** e **Vite**.

## ✨ Funcionalidades

- **Personagem Active-Ragdoll**: equilíbrio por mola, inclinação ao correr, cabeça articulada com expressões faciais, modo Ragdoll (`R`) e personalização de cores e chapéus (`Tab`).
- **Agarrar e Arremessar com as Duas Mãos**: juntas físicas reais em cada mão (`Clique Esq / Q` e `Clique Dir / E`), mira 3D com arco parabólico, controle de força (`Segurar F`) e assistência de cesta (`V`).
- **Ilha 1 — Ilha da Praça**: pizzaria, pirâmide de caixas, boliche, cama elástica, gangorra com física real, barra giratória e quadra de basquete com placar e confetes.
- **Ponte Suspensa Colorida**: liga as duas ilhas sobre o oceano para atravessar andando e levando objetos.
- **Ilha 2 — Ilha Diversão & Wobbly Bistrô**:
  - **Restaurante Wobbly Bistrô** com mesas, guarda-sóis, hambúrguer giratório no telhado e comidas físicas (hambúrguer, bolo e milkshake).
  - **Parquinho de Diversões** com Roda-Gigante funcional, Carrossel giratório com cavalinhos, Escorregador gigante com piscina de bolinhas, balanço de pêndulo e barraca Derruba-Latas.

## 🎮 Controles

| Tecla / Mouse | Ação |
| --- | --- |
| `W A S D` / Setas | Mover |
| `Shift` | Correr |
| `Espaço` | Pular |
| `Botão Esq` / `Q` | Mão Esquerda (Agarrar) |
| `Botão Dir` / `E` | Mão Direita (Agarrar) |
| `Segurar F` | Carregar força e arremessar |
| `V` | Arremesso fácil na cesta |
| `R` | Ativar / Desativar Ragdoll |
| `T` | Gerar brinquedo aleatório |
| `Tab` | Personalizar personagem e gerar objetos |
| `Backspace` | Reiniciar objetos |

## 🚀 Como rodar localmente

```bash
npm install
npm run dev
```

Depois abra `http://localhost:5173/` no navegador.
