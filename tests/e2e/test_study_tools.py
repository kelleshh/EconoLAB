import re

import pytest
from playwright.sync_api import expect

pytestmark = pytest.mark.e2e


def test_first_visit_tour_and_collapsed_navigation(page, lab_url):
    page.goto(lab_url)
    tour = page.get_by_role("dialog")
    expect(tour).to_contain_text("Шаг 1 из 3")
    page.get_by_role("button", name="Далее").click()
    expect(tour).to_contain_text("форму связи")
    tour.get_by_role("button", name="Пропустить").click()
    page.get_by_role("button", name="Свернуть меню").click()
    page.reload()
    expect(tour).to_have_count(0)
    expect(page.get_by_role("button", name="Развернуть меню")).to_be_visible()
    page.get_by_role("button", name="Как пользоваться").click()
    expect(tour).to_be_visible()
    page.keyboard.press("Escape")
    expect(tour).to_have_count(0)
    page.get_by_role("link", name="Тесты по темам", exact=True).click()
    page.get_by_role("radio", name="Примерно на 17,35%").check()
    page.get_by_role("button", name="Проверить ответ").click()
    expect(page.locator(".quiz-feedback")).to_contain_text("Верно")
    page.get_by_role("button", name="Следующий вопрос").click()
    expect(page.locator("#quiz-question")).to_contain_text("12·ln")


def test_housing_surface_and_diagnostics(page, lab_url):
    page.goto(lab_url + "/#data/housing")
    expect(page.locator("#model-spec")).to_have_value("quadratic_surface")
    expect(page.locator("#analysis-plot canvas")).to_be_visible()
    page.locator("#analyzer-plot").select_option("influence")
    expect(page.locator("#analysis-plot svg circle").first).to_be_visible()
    page.locator('[data-pane="diagnostics"]').click()
    page.get_by_text("RESET Рамсея", exact=True).click()
    expect(page.locator("details[open]")).to_contain_text("квадрате прогноза")


def test_compare_nonlinear_and_linear_fits_on_the_same_cars(page, lab_url):
    page.goto(lab_url + "/#data/cars")
    page.get_by_label("Сравнить с прямой").check()
    comparison = page.locator(".comparison output")
    expect(comparison).to_contain_text(re.compile(r"7\s?474,814"))
    expect(comparison).to_contain_text(re.compile(r"7\s?110,451"))
    expect(comparison).to_contain_text("n = 398")


def test_one_column_csv_can_be_analyzed_without_regression(page, lab_url):
    page.goto(lab_url + "/#data")
    page.locator("#source").select_option("csv")
    page.locator("#csv-file").set_input_files(
        {
            "name": "prices.csv",
            "mimeType": "text/csv",
            "buffer": b"price\n2\n4\n6\n8\n10\n",
        }
    )
    page.locator('[data-pane="tests"]').click()
    page.locator('input[name="null_value"]').fill("6")
    page.get_by_role("button", name="Проверить гипотезу", exact=True).click()
    output = page.locator(".test-output")
    expect(output).to_contain_text("Одновыборочный t-тест")
    expect(output.locator("td").nth(1)).to_have_text("0")
    expect(output.locator("td").nth(3)).to_have_text("1")


def test_text_only_csv_uses_contingency_table(page, lab_url):
    page.goto(lab_url + "/#data/housing")
    page.locator("#source").select_option("csv")
    page.locator("#csv-file").set_input_files(
        {
            "name": "sectors.csv",
            "mimeType": "text/csv",
            "buffer": b"sector,area\n"
            + b"retail,west\n" * 12
            + b"trade,east\n" * 12
            + b"trade,west\n" * 3
            + b"retail,east\n" * 3,
        }
    )
    page.locator('[data-pane="tests"]').click()
    expect(page.locator('select[name="test"]')).to_have_value("chi_square")
    page.get_by_role("button", name="Как пользоваться").click()
    page.get_by_role("button", name="Пропустить").click()
    expect(page.locator("#source")).to_have_value("csv")
    page.get_by_role("button", name="Проверить гипотезу", exact=True).click()
    expect(page.locator(".test-output")).to_contain_text("10,8")
    expect(page.locator(".test-output")).to_contain_text("V Крамера")
    page.get_by_text("Ожидаемые частоты при независимости").click()
    expect(page.locator(".test-output details[open]")).to_contain_text("7,5")
