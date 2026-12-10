-- O prontuario antigo (/legacy/) saiu do ar. Estas duas tabelas eram so
-- dele (a ficha inteira de cada paciente num JSON so, dono = medico).
-- Os dados de paciente passam a viver no modelo novo (paciente e medicos
-- vinculados). Em producao havia so um paciente de teste.
DROP TABLE IF EXISTS paciente;
DROP TABLE IF EXISTS registro;
