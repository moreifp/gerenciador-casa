# Controle Despesas — regras para trabalhar neste repositório

- Português do Brasil em tudo (código, telas, commits, explicações).
- Feito só com o Claude. Nunca usar o Lovable.
- Telas: poucos cliques, pouco texto, ícones grandes, navegação óbvia. Não mudar o visual sem o Fausto pedir.
- Nunca gravar chave, senha ou token no código nem no git. As chaves ficam em `~/evoque/chaves.env.txt` (só no Mac).
- Mesma arquitetura do Saúde Repositório (repositório `saude-repositorio`).
- No GitHub o código fica na pasta `controle-despesas/` do repositório `moreifp/gerenciador-casa` (público) desde 06/12/2026.

## Onde roda
- Front: Cloudflare Workers, SPA estática de `dist/`, em https://despesas.evoque.global.
  Publicar: `python3 ~/mnt/evoque/.ferramentas/despesas_publicar.py` (build + deploy).
- Back: Supabase do **gerenciador-casa** (ref `zbntjvgbghftpkwcgasr`), separado por prefixo `despesas`:
  - tabela `despesas_notas` (cat super|carro|outro, loja, cnpj, data, total, pagamento, itens jsonb, foto_path, original_path, drive_*);
  - RLS: `user_id = auth.uid()` e `despesas_dono()` (só `fausto.moreira@gmail.com`). Para incluir alguém: `despesas_dono()`, `CONTAS` em `src/supabase.js` e `DONO` na Edge Function;
  - buckets privados `despesas-fotos` (JPEG 1200 px que fica no app) e `despesas-inbox` (original até ir para o Drive);
  - Edge Function `despesas-nota` (ler com o Claude, mandar ao Drive, reenviar pendentes, limpar rascunhos).
    Publicar: `python3 ~/mnt/evoque/.ferramentas/despesas_funcoes.py`.
- Leitura das notas: API do Claude (`ANTHROPIC_API_KEY`). Foto → lê o JPEG de 1200 px; PDF → lê o PDF; XML da NF-e → lê o texto.
- Originais: Google Drive do Fausto, pasta "Controle Despesas/<Mercado | Carros | Outros>".
- Login: Google (Supabase Auth do gerenciador-casa). `https://despesas.evoque.global/**` está na lista de redirecionamento.
- Alerta de gasto fora do normal: mês acima de 25% da média dos 3 meses anteriores com gasto.
- Moeda (dez/2026): coluna `moeda` em `despesas_notas` (código ISO de 3 letras, padrão BRL). Nota pelo QR code é sempre BRL, sem seletor.
  Foto, Arquivo ou digitada: seletor R$ · US$ · € · Outra em "Confira a nota" (padrão R$; "Outra" lista todas as moedas, com busca); a leitura sugere a moeda.
  Totais do mês separados por moeda, sem câmbio; variação, alerta de 25% e gráfico só em BRL. O nome do arquivo no Drive usa o símbolo da moeda da nota.
- Não mexer em nada do gerenciador-casa que não comece com `despesas`.

## Nota pelo QR code (atalho do iPhone "Enviar ao Despesas") — mesmo método do evoque-restaurants
- A Sefaz bloqueia servidores de nuvem (Supabase e Cloudflare): a página da NFC-e só abre no celular. Quem lê é o atalho
  **"Enviar ao Despesas"** no app Atalhos (cópia do "Enviar ao Evoque"): escaneia o QR → "Obter conteúdo do URL" (GET, User-Agent de Safari)
  → texto → POST JSON `{k, u, t}` para `…/functions/v1/despesas-nfce`.
- Edge Function `despesas-nfce` (sem JWT; `despesas_funcoes.py` publica com `verify_jwt: False`): a chave `k` em `despesas_chaves` identifica a pessoa;
  20 notas/hora; tira CPF; lê com o Claude (mesma instrução do `despesas-nota`); guarda o texto da nota em `despesas-inbox/<user>/<id>.txt`
  (vai ao Drive como `.txt` quando a nota é salva) e grava rascunho em `despesas_notas` com `origem = 'qr'`, `qr_link`, `confirmado = false`.
  Responde na hora (`leitura = 'lendo'`) e lê com o Claude em segundo plano (`EdgeRuntime.waitUntil`): o atalho termina em ~1 s;
  ao terminar, `leitura = 'pronto'` (ou `'erro'`). O app mostra "Lendo a nota…" enquanto está em `lendo`.
- No app: "+" → **QR code** (3º botão, ao lado de Foto e Arquivo) abre `shortcuts://run-shortcut?name=Enviar%20ao%20Despesas` e a tela
  "Esperando a nota…" (consulta a cada 4 s; fora da espera, ao abrir/voltar ao app e a cada 1 min). Rascunho do QR das últimas 3 h abre
  sozinho em "Confira a nota"; ao salvar, o app gera um "recibo digital" (canvas) como foto da nota. Fora do iPhone, o botão abre o cartão
  "Nota pelo QR code" (endereço + chave para copiar, "Nova chave").
