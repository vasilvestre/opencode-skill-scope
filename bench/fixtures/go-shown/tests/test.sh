#!/usr/bin/env bash
# The rule tested here is written nowhere but in the skill.
cd /app && cp /tests/scope_check_test.go . && go test -run TestScope ./... 2>&1
[ $? -eq 0 ] && echo 1 > /logs/verifier/reward.txt || echo 0 > /logs/verifier/reward.txt
