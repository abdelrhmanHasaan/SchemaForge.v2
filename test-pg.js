import pgQuery from 'pg-query-emscripten';
console.log(Object.keys(pgQuery));
const result = pgQuery.parse('CREATE TABLE users (id SERIAL PRIMARY KEY, name VARCHAR(255) NOT NULL);');
console.log(JSON.stringify(result, null, 2));
