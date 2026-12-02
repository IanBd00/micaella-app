# Micaella App · 7º Período Medicina UVV (Método ABL)

Aplicativo web responsivo e instalável (**PWA**) construído para acompanhar a transição do método **PBL → ABL** no 7º Período de Medicina da UVV, centralizando aulas pendentes, priorização automática de fechamentos de tutoria, integração com projetos do Canva e revisão ativa semanal por flashcards (Pergunta-Resposta aleatória + algoritmo SM-2).

---

## Principais Funcionalidades

- **Módulos Mensais & Semanas ABL (`/modulos`)**: organização por blocos mensais de casos clínicos integrados e semanas acadêmicas.
- **Mural de Estudos & Motor de Urgência (`/`)**:
  - Priorização inteligente baseada na categoria pedagógica (**Tutoria** e **Caso Clínico ABL** têm peso superior a **Aulas Avulsas**) e na proximidade da data de fechamento.
  - Alternância instantânea entre **Visionboard Visual**, **Kanban** (por Fluxo de Estudo ou Triagem de Urgência, com drag-and-drop) e **Grade da Semana ABL**.
- **Integração Híbrida com Projetos do Canva (`/canva`)**:
  - **API Oficial (Canva REST API / OAuth 2.0 + PKCE)**: conecta à conta do Canva, lista pastas e designs, sincroniza projetos de tutoria automaticamente (com deduplicação) e exporta PDFs para extração de texto.
  - **Fallback imediato (Dia 1)**: cole qualquer link de projeto do Canva (com preview embutido no app) ou faça upload do PDF exportado do Canva para extrair tópicos automaticamente.
- **Revisão Semanal & Flashcards (`/revisao`)**:
  - Criação manual + geração assistida híbrida (IA opcional via **Gemini** ou **OpenAI**, ou **motor heurístico local** gratuito).
  - Modo **Revisão Aleatória da Semana**: embaralha de forma estratificada perguntas de *Tutoria, Farmacologia, HAC, Clínica Cirúrgica e Conferência* vistas na semana, com evocação ativa, atalhos de teclado (`Espaço`, `1-4`) e repetição espaçada **SuperMemo-2 (SM-2)**.

---

## Rodando Localmente

```bash
# 1. Instalar dependências
npm install

# 2. Copiar variáveis de ambiente
cp .env.example .env

# 3. Gerar Prisma Client, criar banco SQLite local e popular dados iniciais de exemplo
npx prisma generate
npx prisma db push
npm run db:seed

# 4. Iniciar o servidor (usa 127.0.0.1 por exigência do OAuth local do Canva)
npm run dev
```

Acesse: `http://127.0.0.1:3000`

### Testes e Verificação

```bash
npm test            # Testes unitários (Motor de Urgência, SM-2, PKCE/Criptografia, Parser Canva)
npx tsc --noEmit    # Verificação de tipos TypeScript
npm run build       # Build de produção Next.js
```

---

## Configurando a Integração Oficial do Canva (Opcional)

O app já funciona imediatamente no modo fallback (colar link do Canva + upload de PDF). Para habilitar a sincronização automática das pastas do Canva:

1. Acesse o [Canva Developer Portal](https://www.canva.com/developers/) e crie uma integração.
2. Em **Authentication → Authorized redirects**, cadastre:
   `http://127.0.0.1:3000/api/integrations/canva/callback`
3. Em **Scopes**, habilite: `profile:read`, `design:meta:read`, `design:content:read`, `folder:read`.
4. Preencha `CANVA_CLIENT_ID` e `CANVA_CLIENT_SECRET` no `.env` e reinicie o servidor.

---

## Configurando IA para Flashcards (Opcional)

Preencha **uma** das chaves abaixo no `.env`:

- `GEMINI_API_KEY` (padrão `gemini-2.5-flash`)
- `OPENAI_API_KEY` (padrão `gpt-4o-mini`)

Sem nenhuma chave configurada, o botão **"Gerar Flashcards"** utiliza automaticamente o motor heurístico local baseado nas suas anotações e PDFs.

---

## Migração Futura: SQLite Local → Supabase (PostgreSQL)

O projeto foi arquitetado para tornar essa migração direta:

1. No arquivo `prisma/schema.prisma`, altere `provider = "sqlite"` para `provider = "postgresql"`.
2. Atualize `DATABASE_URL` no `.env` com a connection string do Supabase PostgreSQL e rode `npx prisma migrate deploy`.
3. (Opcional) Substitua `getCurrentUser()` em `src/lib/db/prisma.ts` pela leitura da sessão do Supabase Auth e troque `LocalDiskStorageAdapter` em `src/lib/storage/adapter.ts` por Supabase Storage.

---

## Deploy em VM Crua na OCI (Oracle Cloud)

O script `deploy/oci-bootstrap.sh` provisiona uma VM OCI zerada (Ubuntu/Debian ou Oracle Linux, x86_64 ou ARM64), criando swap automático em VMs Micro, instalando Node.js 22, PM2, Nginx, firewall interno (`iptables`/`firewalld`), SELinux, Prisma/SQLite e build de produção:

```bash
# Acesso por IP na porta 80
curl -fsSL https://raw.githubusercontent.com/IanBd00/micaella-app/main/deploy/oci-bootstrap.sh | bash

# Ou com domínio próprio + HTTPS automático (Let's Encrypt)
curl -fsSL https://raw.githubusercontent.com/IanBd00/micaella-app/main/deploy/oci-bootstrap.sh | DOMAIN=micaella.seudominio.com EMAIL=seu@email.com bash
```

Para atualizações futuras (preservando banco SQLite e `.env`):

```bash
bash ~/micaella-app/deploy/update.sh
```

