terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.4"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

variable "aws_region" {
  type    = string
  default = "eu-central-1"
}

variable "existing_bucket_name" {
  type = string
}

variable "monthly_limit" {
  type    = number
  default = 400
}

variable "app_shared_secret" {
  type      = string
  sensitive = true
}

data "aws_s3_bucket" "existing_models" {
  bucket = var.existing_bucket_name
}

resource "aws_dynamodb_table" "quota" {
  name         = "FileManagerModelDownloadQuota"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "monthKey"

  attribute {
    name = "monthKey"
    type = "S"
  }
}

data "aws_iam_policy_document" "lambda_assume_role" {
  statement {
    effect = "Allow"
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
    actions = ["sts:AssumeRole"]
  }
}

resource "aws_iam_role" "lambda_role" {
  name               = "get-model-download-urls-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json
}

resource "aws_iam_role_policy_attachment" "lambda_basic_logs" {
  role       = aws_iam_role.lambda_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "lambda_permissions" {
  statement {
    effect = "Allow"
    actions = [
      "s3:GetObject"
    ]
    resources = [
      "${data.aws_s3_bucket.existing_models.arn}/v1/*"
    ]
  }

  statement {
    effect = "Allow"
    actions = [
      "dynamodb:UpdateItem",
      "dynamodb:GetItem"
    ]
    resources = [
      aws_dynamodb_table.quota.arn
    ]
  }
}

resource "aws_iam_role_policy" "lambda_permissions" {
  name   = "s3-and-dynamodb-quota-policy"
  role   = aws_iam_role.lambda_role.id
  policy = data.aws_iam_policy_document.lambda_permissions.json
}

data "archive_file" "lambda_zip" {
  type        = "zip"
  source_dir  = "${path.module}/lambda"
  output_path = "${path.module}/.terraform/lambda.zip"
}

resource "aws_lambda_function" "get_urls" {
  function_name    = "getModelDownloadUrls"
  role             = aws_iam_role.lambda_role.arn
  runtime          = "nodejs22.x"
  handler          = "index.handler"
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  timeout          = 10
  memory_size      = 128

  environment {
    variables = {
      BUCKET_NAME       = data.aws_s3_bucket.existing_models.bucket
      TABLE_NAME        = aws_dynamodb_table.quota.name
      MONTHLY_LIMIT     = tostring(var.monthly_limit)
      APP_SHARED_SECRET = var.app_shared_secret
    }
  }

  depends_on = [aws_iam_role_policy_attachment.lambda_basic_logs]
}

resource "aws_lambda_function_url" "get_urls_url" {
  function_name      = aws_lambda_function.get_urls.function_name
  authorization_type = "NONE"
}

resource "aws_lambda_permission" "allow_function_url" {
  statement_id           = "AllowFunctionURLInvoke"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.get_urls.function_name
  principal              = "*"
  function_url_auth_type = aws_lambda_function_url.get_urls_url.authorization_type
}

resource "aws_lambda_permission" "allow_function_url_invoke" {
  statement_id             = "AllowFunctionURLInvokeFunction"
  action                   = "lambda:InvokeFunction"
  function_name            = aws_lambda_function.get_urls.function_name
  principal                = "*"
  invoked_via_function_url = true
}

output "function_url" {
  value = aws_lambda_function_url.get_urls_url.function_url
}

output "referenced_bucket_name" {
  value = data.aws_s3_bucket.existing_models.bucket
}