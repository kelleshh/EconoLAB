import pytest
from playwright.sync_api import expect


@pytest.mark.e2e
def test_same_file_can_be_retried_after_interrupted_upload(page, lab_url):
    page.goto(lab_url + "/#data")
    page.locator("#source").select_option("csv")
    page.route("**/api/csv?*", lambda route: route.abort(), times=1)
    page.locator("#csv-file").set_input_files(
        {
            "name": "sample.csv",
            "mimeType": "text/csv",
            "buffer": b"x,y\n1,3\n2,5\n3,4\n4,8",
        }
    )
    retry = page.get_by_role("button", name="Прочитать файл ещё раз")
    expect(retry).to_be_visible()
    expect(page.locator("#analysis-plot")).to_have_count(0)
    retry.click()
    page.locator("#estimate").click()
    page.get_by_role("button", name="Коэффициенты", exact=True).click()
    expect(page.locator("#report-body table")).to_be_visible()
    expect(retry).to_be_hidden()
