#!/bin/sh
# Creates the Weather Sentry Kafka topics. Run by the kafka-init service in docker-compose.yml.
# --if-not-exists makes it safe to run on every `docker compose up`.
# Must keep LF line endings (see .gitattributes) or sh fails inside the container.
set -e

BOOTSTRAP="${KAFKA_BOOTSTRAP:-kafka:19092}"
KT=/opt/kafka/bin/kafka-topics.sh

create_topic() {
  name=$1; partitions=$2; shift 2
  "$KT" --bootstrap-server "$BOOTSTRAP" --create --if-not-exists \
    --topic "$name" --partitions "$partitions" --replication-factor 1 "$@"
  echo "ready: $name"
}

DAY=86400000

create_topic weather.observations.raw   3 --config retention.ms=$DAY
create_topic hazards.detected           3 --config retention.ms=$((7 * DAY))
create_topic warnings.issued            3 --config retention.ms=$((7 * DAY))
create_topic warnings.matched           3 --config retention.ms=$((7 * DAY))
create_topic recommendations.generated  3 --config retention.ms=$((7 * DAY))
create_topic weather-sentry.dlq         1 --config retention.ms=$((14 * DAY))

"$KT" --bootstrap-server "$BOOTSTRAP" --list
