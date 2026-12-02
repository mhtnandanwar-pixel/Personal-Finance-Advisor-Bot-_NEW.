#define _POSIX_C_SOURCE 200809L
#include <ctype.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static double read_number(const char *json, const char *key, int *ok) {
    char needle[80];
    if (snprintf(needle, sizeof(needle), "\"%s\"", key) >= (int)sizeof(needle)) {
        *ok = 0;
        return 0.0;
    }
    const char *p = strstr(json, needle);
    if (!p) return 0.0;
    p += strlen(needle);
    while (isspace((unsigned char)*p)) p++;
    if (*p++ != ':') {
        *ok = 0;
        return 0.0;
    }
    while (isspace((unsigned char)*p)) p++;
    char *end = NULL;
    double value = strtod(p, &end);
    if (end == p || !isfinite(value) || value < 0.0 || value > 1000000000000.0) {
        *ok = 0;
        return 0.0;
    }
    return value;
}

int main(void) {
    char input[8192];
    size_t length = fread(input, 1, sizeof(input) - 1, stdin);
    input[length] = '\0';
    int ok = 1;
    double income = read_number(input, "income", &ok);
    double housing = read_number(input, "housing", &ok);
    double food = read_number(input, "food", &ok);
    double transport = read_number(input, "transport", &ok);
    double utilities = read_number(input, "utilities", &ok);
    double debt = read_number(input, "debt", &ok);
    double lifestyle = read_number(input, "lifestyle", &ok);
    double savings_goal = read_number(input, "savingsGoal", &ok);
    double current_savings = read_number(input, "currentSavings", &ok);

    if (!ok || income <= 0.0) {
        fputs("{\"error\":\"Enter a monthly income above zero and non-negative amounts.\"}\n", stdout);
        return 2;
    }

    double expenses = housing + food + transport + utilities + debt + lifestyle;
    double remaining = income - expenses;
    double savings_rate = (remaining / income) * 100.0;
    double essential = housing + food + transport + utilities + debt;
    double target_progress = savings_goal > 0.0
        ? fmin((current_savings / savings_goal) * 100.0, 100.0) : 0.0;
    double annual_surplus = remaining * 12.0;

    printf("{\"income\":%.2f,\"expenses\":%.2f,\"remaining\":%.2f,"
           "\"savingsRate\":%.2f,\"essential\":%.2f,\"flexible\":%.2f,"
           "\"annualSurplus\":%.2f,\"savingsGoal\":%.2f,\"currentSavings\":%.2f,"
           "\"goalProgress\":%.2f}\n",
           income, expenses, remaining, savings_rate, essential, lifestyle,
           annual_surplus, savings_goal, current_savings, target_progress);
    return 0;
}
