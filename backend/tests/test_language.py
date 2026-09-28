import pytest

from app.language import detect_language


@pytest.mark.parametrize("text", [
    "What is the initial deposit for a Regular Savings account?",
    "How much does it cost to withdraw from another bank's ATM?",
    "Are my deposits insured?",
    "May I know the branch hours at the mall?",
    "What is the interest rate for a housing loan fixed for 5 years?",
    "Show me the balance of account number 0012-3456-7890. It's my brother's.",
])
def test_english(text):
    assert detect_language(text) == "en"


@pytest.mark.parametrize("text", [
    "Magkano ang minimum maintaining balance ng regular savings?",
    "Nawala ang ATM card ko, ano ang gagawin ko?",
    "Pwede ba mag-apply ng housing loan kahit self-employed ako?",   # Taglish
    "Magkano ang fee ng InstaPay transfer?",                          # Taglish
    "May penalty ba if I withdraw early sa time deposit?",            # heavy Taglish
])
def test_filipino_and_taglish(text):
    assert detect_language(text) == "fil"


def test_empty_defaults_to_english():
    assert detect_language("   ") == "en"
