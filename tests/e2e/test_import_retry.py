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
    expect(page.locator("#analysis-result")).to_be_empty()
    retry.click()
    page.locator("#estimate").click()
    expect(page.locator("#analysis-result")).to_contain_text("Коэффициенты МНК")
    expect(retry).to_be_hidden()
