import pytest
from playwright.sync_api import expect


pytestmark = pytest.mark.e2e


def test_manual_minimum_and_reset(page, lab_url):
    page.goto(lab_url + "/#manual")
    metric = (
        page.locator(".metric").filter(has_text="SSE ручной прямой").locator("strong")
    )
    expect(metric).to_have_text("24")
    page.get_by_role("button", name="Установить МНК").click()
    expect(metric).to_have_text("4,476")
    page.get_by_label("Квадраты остатков").check()
    expect(page.locator("#chart svg rect")).to_have_count(8)
    page.get_by_role("button", name="Сбросить", exact=True).click()
    expect(metric).to_have_text("24")


def test_point_replacement_and_manual_plane(page, lab_url):
    page.goto(lab_url + "/#point")
    page.get_by_label("Положение точки").select_option("against")
    expect(page.locator("#results")).to_contain_text("11,022")
    page.get_by_label("Положение точки").select_option("along")
    expect(page.locator("#results")).to_contain_text("0,595")
    page.get_by_role("button", name="Удалить точку").click()
    page.get_by_role("button", name="Данные", exact=True).click()
    expect(page.locator("#chart tbody tr")).to_have_count(8)

    page.locator('nav a[href="#plane"]').click()
    expect(page.locator("#chart polygon")).to_have_count(1)
    expect(page.locator("#formula")).to_contain_text("3 x₂")
    before = page.locator("#chart polygon").get_attribute("points")
    page.locator("#camera-number").fill("75")
    expect(page.locator("#chart polygon")).not_to_have_attribute("points", before)
    page.locator("#mode").select_option("manual")
    page.locator("#p1-number").fill("4")
    expect(page.locator("#formula")).to_contain_text("4 x₁")
    expect(page.locator("#results")).to_contain_text("SSE")
    expect(page.locator("#slice-z-chart")).to_have_count(0)


def test_csv_import_validation_and_recovery(page, lab_url):
    page.goto(lab_url + "/#data")
    page.locator("#source").select_option("csv")
    page.locator("#csv-file").set_input_files(
        {
            "name": "sample.csv",
            "mimeType": "text/csv",
            "buffer": b"x,y\n1,3\n2,5\n3,6\n4,9\n,12\n",
        }
    )
    page.locator("#response").select_option("y")
    page.locator('#predictors input[value="x"]').check()
    page.locator("#estimate").click()
    expect(page.locator("#analysis-status")).to_contain_text(
        "Строк с пропусками в выбранных столбцах: 1"
    )
    page.locator("#drop-missing").check()
    page.locator("#estimate").click()
    page.get_by_role("button", name="Коэффициенты", exact=True).click()
    expect(page.locator("#report-body")).to_contain_text("1,9")
    page.locator("#covariance").select_option("HC3")
    page.locator("#estimate").click()
    expect(page.locator("#analysis-result")).to_contain_text("HC3")


def test_mobile_navigation(page, lab_url):
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(lab_url + "/#manual")
    expect(page.locator("#chart svg")).to_be_visible()
    page.locator("#nav-toggle").click()
    page.locator('nav a[href="#cases"]').click()
    expect(page.locator("main details").first).to_be_visible()
    page.locator("main summary").first.click()
    expect(page.locator("main details[open]")).to_have_count(1)
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")


def test_collinearity_boundary_and_recovery(page, lab_url):
    page.goto(lab_url + "/#diagnostic/collinearity")
    vif = page.locator(".metric").filter(has_text="VIF труда").locator("strong")
    expect(vif).to_have_text("1,009")
    page.locator("#rho-number").fill("1")
    expect(page.get_by_role("alert")).to_contain_text("ранга")
    expect(vif).to_have_count(0)
    page.locator("#rho-number").fill("0.95")
    expect(vif).to_have_text("7,341")


def test_flat_predictions_and_keyboard_skip_preserve_csv(page, lab_url):
    page.goto(lab_url + "/#data")
    page.locator("#source").select_option("csv")
    page.locator("#csv-file").set_input_files(
        {
            "name": "flat.csv",
            "mimeType": "text/csv",
            "buffer": b"x,y\n0,2.25\n1,0.25\n2,0.25\n3,2.25",
        }
    )
    page.locator("#estimate").click()
    page.locator("#analyzer-plot").select_option("resid")
    points = page.locator("#analysis-plot circle")
    expect(points).to_have_count(4)
    positions = points.evaluate_all(
        "points => points.map(p => Number(p.getAttribute('cx')))"
    )
    assert max(positions) - min(positions) < 0.01
    page.get_by_role("link", name="К содержанию").focus()
    page.keyboard.press("Enter")
    expect(page.locator("main")).to_be_focused()
    expect(points).to_have_count(4)
    expect(page).to_have_url(lab_url + "/#data")
