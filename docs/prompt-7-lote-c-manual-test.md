# Roteiro manual — Prompt 7, Lote C

Antes do teste, execute **somente** `20260910000700_mock_exams_and_essays.sql` no Supabase SQL Editor.

1. Em **Simulados**, registre um FULL: P1 35 (25 acertos, 5 erros, 5 brancos), P2 45 (30, 10, 5) e P3 70 (50, 15, 5). Confirme total 150, 105 acertos, 30 erros, 15 brancos, líquido 75, bruto 70% e líquido 50%.
2. Tente salvar FULL com uma quantidade oficial alterada e confirme a rejeição.
3. Registre PARTIAL somente com P3 20 (14 acertos, 4 erros, 2 brancos) e confirme líquido 10.
4. Abra **Hoje** e confirme que **QUESTÕES** não aumentou.
5. Edite um simulado ativo; depois anule-o e confirme que permanece no histórico como anulado e não pode mais ser editado.
6. Em **Discursivas**, registre uma **Discursiva** sem nota.
7. Edite-a após uma correção real, informando 12/15 e a fonte da correção; confirme 80%.
8. Tente salvar uma nota sem fonte da correção e confirme a rejeição.
9. Registre **Informação técnica** com correção 28/35 e confirme 80%.
10. Feche e reabra o aplicativo e confirme a persistência dos registros.
11. Na Web, confirme os mesmos registros e operações.
12. Entre com uma segunda conta e confirme isolamento completo dos dois históricos.
