# AnonyGym

Aplicativo mobile de treinos em casa, **offline-first**, desenvolvido com **React Native**, **Expo (SDK 58)** e **TypeScript**. Gera automaticamente uma rotina semanal organizada de segunda a sábado (com domingo de descanso), respeitando recuperação muscular, nível, objetivo, tempo disponível e equipamentos.

[![Android APK](https://img.shields.io/badge/Download-APK%20v1.1.0-22C55E?style=for-the-badge&logo=android&logoColor=white)](https://github.com/7u1zFelipe/anonygym/releases/latest)
![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?style=for-the-badge&logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)

---

## Download (Android)

Baixe o instalador `.apk` mais recente diretamente na aba de Releases:

- **[Baixar AnonyGym.apk (v1.1.0)](https://github.com/7u1zFelipe/anonygym/releases/latest)**

---

## Principais Funcionalidades

- **Geração Automática de Treinos (Seg–Sáb):** Divisões semanais inteligentes que evitam repetição excessiva, alternam intensidades e respeitam recuperação muscular, mantendo o domingo como descanso programado.
- **Execução Guiada & Animações Biomecânicas:** 41 exercícios com animações vetoriais articuladas individuais, indicador de progresso (`Exercício X de Y`), marcação de séries, substituição rápida (*apenas hoje* ou *toda a semana*) e controle de pausa/movimento reduzido.
- **Cronômetro de Descanso em Segundo Plano:** Contagem regressiva precisa por timestamp (`restEndAt - Date.now()`), controles de `Pausar/Retomar`, `Reiniciar`, `-15s`, `+15s`, `Pular`, alerta sonoro offline e notificação local no Android mesmo com a tela bloqueada.
- **Troca Flexível na Tela Inicial:** Opção **"Escolher outro treino"** para realizar qualquer treino da semana no dia atual sem perder o planejamento.
- **Calendário Mensal & Evolução Real:** Marcações distintas para dias concluídos (verde), descanso (cinza) e não realizados (vermelho discreto), além de estatísticas reais, sequência (*streak*) e gráfico de peso corporal.
- **Biblioteca Offline & Personalização:** Catálogo completo organizado por grupos musculares, tema escuro padrão com alternância para tema claro e persistência 100% local.

---

## Stack & Arquitetura

- **Framework:** React Native `0.88` + Expo `~58.1` + Expo Router
- **Linguagem:** TypeScript (`strict: true`)
- **Persistência & Nativo:** `AsyncStorage`, `expo-notifications`, `expo-audio`, `expo-haptics`, `react-native-svg`
- **Qualidade & Testes:** ESLint (`expo lint`), `tsc --noEmit` e Jest (`ts-jest`)

```text
src/
├── app/                 # Telas e rotas (Expo Router)
│   ├── (tabs)/          # Abas principais: Início, Calendário, Evolução, Perfil
│   ├── workout.tsx      # Execução do treino + cronômetro
│   ├── summary.tsx      # Resumo e conclusão do treino
│   ├── library.tsx      # Biblioteca offline de exercícios
│   ├── onboarding.tsx   # Configuração inicial
│   └── edit-profile.tsx # Edição de perfil e regeneração semanal
├── components/          # Ilustrações animadas, cronômetro, gráficos e modais
├── context/             # Estado global, persistência e ciclo de vida
├── data/                # Catálogo dos 41 exercícios
├── services/            # Motor de treinos, animações, timer, calendário e notificações
└── theme/               # Design tokens (Dark / Light)
```

---

## Como Rodar Localmente

```bash
# Instalar dependências
npm install

# Iniciar servidor de desenvolvimento
npx expo start

# Rodar verificações
npm run lint
npm run typecheck
npm test
```

### Compilar APK localmente (Android)

```powershell
cd android
.\gradlew.bat assembleRelease
```
