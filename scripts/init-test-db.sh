#!/bin/sh
set -e

# Automatically create test database alongside default application database if it does not exist
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE shopsphere_backend_test'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'shopsphere_backend_test')\gexec
    GRANT ALL PRIVILEGES ON DATABASE shopsphere_backend_test TO "$POSTGRES_USER";
EOSQL
