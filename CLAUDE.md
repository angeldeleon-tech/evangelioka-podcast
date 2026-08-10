# EvangelioKA Podcast — Guía para Claude

## ⚠️ Angel trabaja 100% desde el iPhone — nada de consola/terminal

Angel desarrolla estos proyectos **exclusivamente desde el iPhone**. **No** le
pidas correr comandos, `curl`, DevTools de Safari, ni editar `localStorage` a
mano: no le es fácil desde el teléfono. Toda configuración (claves API, tokens,
ajustes) debe hacerse **desde la UI de la app, a puros toques** — si hace falta,
agrega un campo en Ajustes/Config. Para paneles externos (Google Cloud, Vercel,
Supabase, etc.) dale **ligas directas ya pre-llenadas** y hazle el trabajo pesado
tú (buscar IDs, armar las URLs). Idioma: **español (México)**.

Repo del podcast de **Evangelio del Líder / EvangelioKA** (app hermana en el repo
`evangelioKA`). Idioma de trabajo: **español**.

## ⚠️ REGLAS OBLIGATORIAS (no negociables, aplican a TODO cambio, sin excepción)

1. **TODO cambio va directo a `main`.** Commitea y haz `push` a `main`
   directamente — nunca ramas, nunca Pull Requests, a menos que Angel lo pida
   explícitamente en ese momento.
2. **TODO cambio se documenta en `docs/BACKLOG.md` ANTES de terminar la tarea.**
   Sin excepción — fix chico, feature grande, cambio de config, lo que sea:
   qué se hizo, en qué archivo, y por qué (causa raíz si fue un bug). Si no
   quedó en `docs/BACKLOG.md`, la tarea no está terminada. (Crear el archivo si
   aún no existe.)

## Cerrar con botones

Al terminar una ejecución, usa `AskUserQuestion` (botones sí/no o lista) para
proponer el siguiente paso, en lugar de texto libre.
