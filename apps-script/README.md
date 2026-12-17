# Implantar o back-end do Palpite (5 minutos)

O `Codigo.gs` desta pasta fica fora do deploy (`.vercelignore`). Ele usa a mesma planilha do Quiz e cria abas novas (`Palpites` e `Ranking dos palpites`), sem mexer nas abas do quiz.

1. Entre em https://script.google.com com a conta da E3 e clique em **Novo projeto**. Dê o nome **Palpite DAE de Jundiaí**.
2. Apague o conteúdo de `Código.gs` e cole todo o `Codigo.gs` desta pasta. Salve.
3. No seletor de funções, escolha **`prepararPlanilha`** e clique em **Executar**. Autorize quando o Google pedir (só na primeira vez). Isso cria as duas abas e instala o gatilho que reordena o ranking.
4. **Implantar > Nova implantação > Aplicativo da Web**: Executar como **Eu**, Quem tem acesso **Qualquer pessoa**.
5. Copie a URL que termina em `/exec` e cole em `config.js` (`API_URL`).

## Como a organização usa

Aba **Ranking dos palpites**: coluna `horário (Brasília)` com hora, minuto, segundo e milésimo. Quando souber o número real, digite em **B1**. O ranking se reordena sozinho: menor diferença primeiro e, no empate, quem enviou antes. A coluna `observação` avisa os empates. Se não reordenar, rode `reordenarRanking` no editor.

O número real nunca passa pelo site.

## Testar sem Google

`node teste/teste-regras.js` roda o `Codigo.gs` de verdade com uma planilha falsa. `node teste/harness.js` sobe uma API local; abra o site com `?api=http://localhost:8787/exec` (só em localhost).
