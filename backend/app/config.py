from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_host: str = "127.0.0.1"
    app_port: int = 8000
    allowed_hosts: str = "127.0.0.1,localhost,testserver"
    frontend_origin: str = "http://127.0.0.1:5173"
    database_url: str = "sqlite:///./data/alverri.db"
    # optional: lets background lessons also collect video links
    youtube_api_key: str = ""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
