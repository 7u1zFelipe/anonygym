# AnonyGym

Aplicativo mobile de treinos em casa, **offline-first**, desenvolvido com **React Native**, **Expo (SDK 58)** e **TypeScript**. Gera automaticamente uma rotina semanal organizada de segunda a sábado (com domingo de descanso), respeitando recuperação muscular, nível, objetivo, tempo disponível e equipamentos.

[![Android APK](https://img.shields.io/badge/Download-APK%20v1.4.0-1652B2?style=for-the-badge&logo=android&logoColor=white&labelColor=090C11)](https://github.com/7u1zFelipe/anonygym/releases/latest)
![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?style=for-the-badge&logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)

---

## Download (Android)

Baixe o instalador `.apk` mais recente diretamente na aba de Releases (a partir da v1.3.0, o aplicativo também baixa novas atualizações com barra de progresso interna e abre o instalador Android automaticamente):

- **[Baixar AnonyGym.apk (v1.4.0)](https://github.com/7u1zFelipe/anonygym/releases/latest)**

---

## Principais Funcionalidades

- **Visual Atlético Editorial (Obsidian & Electric Cobalt):** Tema escuro padrão com alto contraste alinhado ao azul do ícone e modo claro (*Mineral Chalk & Deep Cobalt*), cartões com bordas sutis, hierarquia tipográfica tabular, lista numerada de exercícios e feedback físico por mola (`MotionPressable`) em botões.
- **Efeitos Sonoros Táteis Configuráveis:** Sons curtos e sutis nos botões principais e marcação de séries, sem interromper sua música de treino (`mixWithOthers`), com opção para ativar ou desativar em **Perfil → Preferências**.
- **Atualização Direta Pelo Aplicativo (Android):** Busca automática e manual no GitHub Releases com barra de progresso real em MB/%, cancelamento seguro com limpeza de cache e abertura automática do instalador do Android após o download.
- **Treinos Personalizados & Montagem da Semana:** Crie quantos treinos próprios quiser com nome livre, monte a sequência exata (1º, 2º, 3º...) acessando o catálogo de 41 exercícios com prévia animada, personalize séries/repetições/tempo/descanso e monte sua semana dia a dia combinando treinos pré-prontos do app, seus treinos personalizados ou dias de descanso.
- **Geração Automática de Treinos (Seg–Sáb):** Divisões semanais inteligentes que evitam repetição excessiva, alternam intensidades e respeitam recuperação muscular, mantendo o domingo como descanso programado (com preservação opcional dos seus dias personalizados ao regenerar a semana).
- **Execução Guiada & Animações Biomecânicas:** 41 exercícios com animações vetoriais articuladas individuais, indicador de progresso (`Exercício X de Y`), marcação de séries, substituição rápida (*apenas hoje* ou *toda a semana*) e controle de pausa/movimento reduzido.
- **Cronômetro de Descanso em Segundo Plano:** Contagem regressiva precisa por timestamp (`restEndAt - Date.now()`), controles de `Pausar/Retomar`, `Reiniciar`, `-15s`, `+15s`, `Pular`, alerta sonoro offline e notificação local no Android mesmo com a tela bloqueada.
- **Troca Flexível na Tela Inicial:** Botões rápidos por ícone (`▶` iniciar/continuar, `⇄` escolher outro treino e `↻` reiniciar sessão) e lista completa de exercícios do dia.
- **Calendário Mensal & Evolução Real:** Marcações distintas para dias concluídos, descanso e não realizados, além de estatísticas reais, sequência (*streak*) e gráfico de peso corporal com área preenchida.
- **Biblioteca Offline & Personalização:** Catálogo completo organizado por grupos musculares e persistência 100% local.

---

## Stack & Arquitetura

- **Framework:** React Native `0.88` + Expo `~58.1` + Expo Router
- **Linguagem:** TypeScript (`strict: true`)
- **Persistência & Nativo:** `AsyncStorage`, `expo-notifications`, `expo-audio`, `expo-haptics`, `expo-file-system`, `expo-intent-launcher`, `react-native-svg`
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
